import type { Accountability, Notification } from '@wbce-d9/types';
import { Action } from '@wbce-d9/constants';
import type { Knex } from 'knex';
import { uniq } from 'lodash-es';
import validateUUID from 'uuid-validate';
import emitter from '../emitter.js';
import env from '../env.js';
import { ForbiddenException } from '../exceptions/forbidden.js';
import logger from '../logger.js';
import type { AbstractServiceOptions, ActionEventParams, Item, MutationOptions, PrimaryKey } from '../types/index.js';
import { getPermissions } from '../utils/get-permissions.js';
import { Url } from '../utils/url.js';
import { userName } from '../utils/user-name.js';
import { ItemsService } from './items.js';
import { NotificationsService } from './notifications.js';
import { UsersService } from './users.js';

export class ActivityService extends ItemsService {
	notificationsService: NotificationsService;

	constructor(options: AbstractServiceOptions) {
		super('directus_activity', options);
		this.notificationsService = new NotificationsService({ knex: this.knex, schema: this.schema });
	}

	override async createOne(data: Partial<Item>, opts?: MutationOptions): Promise<PrimaryKey> {
		// Not a comment (item changes, logins, flow runs): no mention to handle, no extra transaction
		if (data['action'] !== Action.COMMENT || typeof data['comment'] !== 'string') {
			return super.createOne(data, opts);
		}

		let notifications: Partial<Notification>[] = [];
		const nestedActionEvents: ActionEventParams[] = [];

		// The comment and its notifications are saved together, the emails only go once both are committed
		const key = await this.knex.transaction(async (trx) => {
			const activityService = new ItemsService('directus_activity', {
				knex: trx,
				schema: this.schema,
				accountability: this.accountability,
			});

			// Action hooks and the cache purge only run once the transaction is committed, as in createMany
			const primaryKey = await activityService.createOne(data, {
				...opts,
				autoPurgeCache: false,
				bypassEmitAction: (params) => nestedActionEvents.push(params),
			});

			notifications = await this.mentionNotifications(data, trx);

			await new ItemsService('directus_notifications', { knex: trx, schema: this.schema }).createMany(notifications, {
				autoPurgeCache: false,
				bypassEmitAction: (params) => nestedActionEvents.push(params),
				bypassLimits: true,
			});

			return primaryKey;
		});

		if (opts?.emitEvents !== false) {
			for (const nestedActionEvent of nestedActionEvents) {
				if (opts?.bypassEmitAction) {
					opts.bypassEmitAction(nestedActionEvent);
				} else {
					emitter.emitAction(nestedActionEvent.event, nestedActionEvent.meta, nestedActionEvent.context);
				}
			}
		}

		if (this.cache && env['CACHE_AUTO_PURGE'] && opts?.autoPurgeCache !== false) {
			await this.cache.clear();
		}

		for (const notification of notifications) {
			try {
				await this.notificationsService.sendEmail(notification);
			} catch (err: any) {
				logger.error(`Couldn't email user ${notification.recipient} about their mention: ${err.message}`);
			}
		}

		return key;
	}

	private async mentionNotifications(data: Partial<Item>, trx: Knex) {
		const notifications: Partial<Notification>[] = [];
		const comment: string = data['comment'];

		const usersRegExp = new RegExp(/@[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}/gi);

		const mentions = uniq(comment.match(usersRegExp) ?? []);
		const mentionedIds = mentions.map((mention) => mention.substring(1));

		if (mentionedIds.length === 0) return notifications;

		// An unknown user and a user the author can't see get the same 403
		const visibleUsers = await new UsersService({
			knex: trx,
			schema: this.schema,
			accountability: this.accountability,
		}).readMany(mentionedIds, { fields: ['id'] });

		const visibleIds = visibleUsers.map((user) => user['id']);

		if (visibleIds.length !== mentionedIds.length) {
			throw new ForbiddenException();
		}

		const systemUsersService = new UsersService({ knex: trx, schema: this.schema });

		const sender = await systemUsersService.readOne(this.accountability!.user!, {
			fields: ['id', 'first_name', 'last_name', 'email'],
		});

		// One read for all mentions, for the recipients' roles which the author usually can't read
		const users = await systemUsersService.readMany(visibleIds, {
			fields: ['id', 'first_name', 'last_name', 'email', 'role.id', 'role.admin_access', 'role.app_access'],
		});

		for (const user of users) {
			const userID = user['id'];

			try {
				const accountability: Accountability = {
					user: userID,
					role: user['role']?.id ?? null,
					admin: user['role']?.admin_access ?? null,
					app: user['role']?.app_access ?? null,
				};

				accountability.permissions = await getPermissions(accountability, this.schema, trx);

				const usersService = new UsersService({ knex: trx, schema: this.schema, accountability });
				const primaryKeyField = this.schema.collections[data['collection']]!.primary;

				await new ItemsService(data['collection'], { knex: trx, schema: this.schema, accountability }).readOne(
					data['item'],
					{ fields: [primaryKeyField] }
				);

				const templateData = await usersService.readByQuery({
					fields: ['id', 'first_name', 'last_name', 'email'],
					filter: { id: { _in: mentionedIds } },
				});

				const userPreviews = templateData.reduce((acc, user) => {
					acc[user['id']] = `<em>${userName(user)}</em>`;
					return acc;
				}, {} as Record<string, string>);

				let quote = comment;

				for (const mention of mentions) {
					const uuid = mention.substring(1);
					// We only match on UUIDs in the first place. This is just an extra sanity check
					if (validateUUID(uuid) === false) continue;
					quote = quote.replace(new RegExp(mention, 'gm'), userPreviews[uuid] ?? '@Unknown User');
				}

				quote = `> ${quote.replace(/\n+/gm, '\n> ')}`;

				const message = `
Hello ${userName(user)},

${userName(sender)} has mentioned you in a comment:

${quote}

<a href="${new Url(env['PUBLIC_URL'])
					.addPath('admin', 'content', data['collection'], data['item'])
					.toString()}">Click here to view.</a>
`;

				notifications.push({
					recipient: userID,
					sender: sender['id'],
					subject: `You were mentioned in ${data['collection']}`,
					message,
					collection: data['collection'],
					item: data['item'],
				});
			} catch (err: any) {
				if (err instanceof ForbiddenException) {
					logger.warn(`User ${userID} doesn't have proper permissions to receive notification for this item.`);
				} else {
					// Any other error also only skips this user
					logger.warn(err, `Couldn't prepare the mention notification for user ${userID}: ${err.message}`);
				}
			}
		}

		return notifications;
	}
}

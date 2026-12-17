import { Action } from '@wbce-d9/constants';
import type { Accountability, SchemaOverview } from '@wbce-d9/types';
import type { Knex } from 'knex';
import knex from 'knex';
import { createTracker, MockClient, Tracker } from 'knex-mock-client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import emitter from '../emitter.js';
import env from '../env.js';
import { ForbiddenException } from '../exceptions/index.js';
import { getPermissions } from '../utils/get-permissions.js';
import { ActivityService } from './activity.js';
import { AuthorizationService } from './authorization.js';
import { NotificationsService } from './notifications.js';
import { UsersService } from './users.js';

vi.mock('../../src/database/index', () => {
	return { __esModule: true, default: vi.fn(), getDatabaseClient: vi.fn().mockReturnValue('postgres') };
});

vi.mock('../utils/get-permissions.js', () => ({ getPermissions: vi.fn().mockResolvedValue([]) }));

const testSchema = {
	collections: {
		directus_activity: {
			collection: 'directus_activity',
			primary: 'id',
			singleton: false,
			sortField: null,
			note: null,
			accountability: null,
			fields: {
				id: {
					field: 'id',
					defaultValue: null,
					nullable: false,
					generated: true,
					type: 'integer',
					dbType: 'integer',
					precision: null,
					scale: null,
					special: [],
					note: null,
					validation: null,
					alias: false,
				},
			},
		},
	},
	relations: [],
} as SchemaOverview;

testSchema.collections['directus_notifications'] = { ...testSchema.collections['directus_activity']! };
testSchema.collections['articles'] = { ...testSchema.collections['directus_activity']!, collection: 'articles' };

const senderId = '07a5fee0-c168-49e2-8e33-4bae280e0c48';
const mentionedId = 'abedf9a4-6956-4a9c-8904-c1aa08a68173';

const readArticles = {
	id: 1,
	role: null,
	collection: 'articles',
	action: 'read' as const,
	permissions: {},
	validation: {},
	presets: {},
	fields: ['*'],
};

const comment = { action: Action.COMMENT, collection: 'articles', item: '1', comment: `Hello @${mentionedId}` };

describe('Services / Activity', () => {
	let db: Knex;
	let tracker: Tracker;

	beforeAll(() => {
		db = knex.default({ client: MockClient });
		tracker = createTracker(db);
	});

	beforeEach(() => {
		// Each mentioned user reads the commented item, which they may read by default
		tracker.on.select('articles').response([{ id: 1 }]);
		vi.mocked(getPermissions).mockResolvedValue([readArticles]);
	});

	afterEach(() => {
		tracker.reset();
		vi.restoreAllMocks();
	});

	describe('createOne', () => {
		it('does not notify mentioned users when the comment is refused', async () => {
			vi.spyOn(UsersService.prototype, 'readOne').mockResolvedValue({ id: senderId });
			vi.spyOn(UsersService.prototype, 'readMany').mockResolvedValue([{ id: mentionedId }]);
			vi.spyOn(UsersService.prototype, 'readByQuery').mockResolvedValue([]);
			const sendEmail = vi.spyOn(NotificationsService.prototype, 'sendEmail').mockResolvedValue();

			const service = new ActivityService({
				knex: db,
				schema: testSchema,
				accountability: { user: senderId, role: null, admin: false, permissions: [] },
			});

			await expect(service.createOne(comment)).rejects.toBeInstanceOf(ForbiddenException);

			expect(tracker.history.insert).toHaveLength(0);
			expect(sendEmail).not.toBeCalled();
		});

		it('does not save the comment nor email anyone when saving a notification fails', async () => {
			vi.spyOn(UsersService.prototype, 'readOne').mockResolvedValue({ id: senderId });
			vi.spyOn(UsersService.prototype, 'readMany').mockResolvedValue([{ id: mentionedId }]);
			vi.spyOn(UsersService.prototype, 'readByQuery').mockResolvedValue([]);
			const sendEmail = vi.spyOn(NotificationsService.prototype, 'sendEmail').mockResolvedValue();
			const emitAction = vi.spyOn(emitter, 'emitAction');

			tracker.on.insert('directus_activity').response([1]);
			tracker.on.insert('directus_notifications').simulateError('notification insert failed');

			const service = new ActivityService({
				knex: db,
				schema: testSchema,
				accountability: { user: senderId, role: null, admin: true },
			});

			await expect(service.createOne(comment)).rejects.toThrow();

			expect(tracker.history.insert[0]!.sql).toContain('directus_activity');
			expect(tracker.history.transactions[0]!.state).toBe('rolled back');
			expect(sendEmail).not.toBeCalled();

			// Only the read of the item by the mentioned user is announced, no creation
			expect(emitAction.mock.calls.map(([event]) => event)).toEqual([['items.read', 'articles.items.read']]);
		});

		it('emails the mentioned users once the comment and its notifications are committed', async () => {
			vi.spyOn(UsersService.prototype, 'readOne').mockResolvedValue({ id: senderId });
			vi.spyOn(UsersService.prototype, 'readMany').mockResolvedValue([{ id: mentionedId }]);
			vi.spyOn(UsersService.prototype, 'readByQuery').mockResolvedValue([]);
			const states: string[] = [];

			const sendEmail = vi.spyOn(NotificationsService.prototype, 'sendEmail').mockImplementation(async () => {
				states.push(tracker.history.transactions[0]!.state);
			});

			tracker.on.insert('directus_activity').response([1]);
			tracker.on.insert('directus_notifications').response([1]);

			const service = new ActivityService({
				knex: db,
				schema: testSchema,
				accountability: { user: senderId, role: null, admin: true },
			});

			await service.createOne(comment);

			expect(sendEmail).toBeCalledTimes(1);
			expect(states).toEqual(['committed']);
		});

		it('runs the comment and notification action hooks once both are committed', async () => {
			vi.spyOn(UsersService.prototype, 'readOne').mockResolvedValue({ id: senderId });
			vi.spyOn(UsersService.prototype, 'readMany').mockResolvedValue([{ id: mentionedId }]);
			vi.spyOn(UsersService.prototype, 'readByQuery').mockResolvedValue([]);
			vi.spyOn(NotificationsService.prototype, 'sendEmail').mockResolvedValue();
			const events: string[] = [];

			vi.spyOn(emitter, 'emitAction').mockImplementation((event) => {
				events.push(`${event} ${tracker.history.transactions[0]!.state}`);
			});

			tracker.on.insert('directus_activity').response([1]);
			tracker.on.insert('directus_notifications').response([1]);

			const service = new ActivityService({
				knex: db,
				schema: testSchema,
				accountability: { user: senderId, role: null, admin: true },
			});

			await service.createOne(comment);

			// The read of the item by the mentioned user is announced when it happens, like any read
			expect(events).toEqual([
				'items.read,articles.items.read ongoing',
				'activity.create committed',
				'notifications.create committed',
			]);
		});

		it('refuses the comment when the author cannot see a mentioned user, whether or not they exist', async () => {
			vi.spyOn(UsersService.prototype, 'readOne').mockResolvedValue({ id: senderId });
			const readers: (Accountability | null)[] = [];

			vi.spyOn(UsersService.prototype, 'readMany').mockImplementation(async function (this: UsersService) {
				readers.push(this.accountability);
				return [];
			});

			const sendEmail = vi.spyOn(NotificationsService.prototype, 'sendEmail').mockResolvedValue();

			const accountability = { user: senderId, role: null, admin: false, permissions: [] };

			const service = new ActivityService({ knex: db, schema: testSchema, accountability });

			vi.spyOn(AuthorizationService.prototype, 'validatePayload').mockImplementation(
				async (_action, _collection, payload) => payload
			);

			tracker.on.insert('directus_activity').response([1]);

			await expect(service.createOne(comment)).rejects.toBeInstanceOf(ForbiddenException);

			expect(readers).toEqual([accountability]);
			expect(tracker.history.transactions[0]!.state).toBe('rolled back');
			expect(sendEmail).not.toBeCalled();
		});

		it('saves a comment without mention from an author who cannot read users', async () => {
			vi.spyOn(UsersService.prototype, 'readOne').mockRejectedValue(new ForbiddenException());
			vi.spyOn(UsersService.prototype, 'readMany').mockRejectedValue(new ForbiddenException());

			vi.spyOn(AuthorizationService.prototype, 'validatePayload').mockImplementation(
				async (_action, _collection, payload) => payload
			);

			tracker.on.insert('directus_activity').response([1]);

			const service = new ActivityService({
				knex: db,
				schema: testSchema,
				accountability: { user: senderId, role: null, admin: false, permissions: [] },
			});

			await expect(service.createOne({ ...comment, comment: 'No mention' })).resolves.toBe(1);

			expect(tracker.history.transactions[0]!.state).toBe('committed');
		});

		it('saves the comment without notifying a mentioned user who cannot read the item', async () => {
			vi.spyOn(UsersService.prototype, 'readOne').mockResolvedValue({ id: senderId });
			vi.spyOn(UsersService.prototype, 'readMany').mockResolvedValue([{ id: mentionedId }]);

			// The mentioned user has no permission on the commented collection
			vi.mocked(getPermissions).mockResolvedValueOnce([]);

			const sendEmail = vi.spyOn(NotificationsService.prototype, 'sendEmail').mockResolvedValue();

			tracker.on.insert('directus_activity').response([1]);

			const service = new ActivityService({
				knex: db,
				schema: testSchema,
				accountability: { user: senderId, role: null, admin: true },
			});

			await expect(service.createOne(comment)).resolves.toBe(1);

			expect(tracker.history.insert.map((query) => query.sql)).toEqual([expect.stringContaining('directus_activity')]);
			expect(sendEmail).not.toBeCalled();
		});

		it('saves the comment without notifying a mentioned admin about a missing item', async () => {
			vi.spyOn(UsersService.prototype, 'readOne').mockResolvedValue({ id: senderId });

			vi.spyOn(UsersService.prototype, 'readMany').mockResolvedValue([
				{ id: mentionedId, role: { id: 'admins', admin_access: true, app_access: true } },
			]);

			const sendEmail = vi.spyOn(NotificationsService.prototype, 'sendEmail').mockResolvedValue();

			tracker.resetHandlers();
			tracker.on.select('articles').response([]);
			tracker.on.insert('directus_activity').response([1]);

			const service = new ActivityService({
				knex: db,
				schema: testSchema,
				accountability: { user: senderId, role: null, admin: true },
			});

			await expect(service.createOne(comment)).resolves.toBe(1);

			expect(tracker.history.select[0]!.sql).toBe(
				'select "articles"."id" from "articles" where "articles"."id" = ? order by "articles"."id" asc limit ?'
			);

			expect(tracker.history.insert.map((query) => query.sql)).toEqual([expect.stringContaining('directus_activity')]);
			expect(tracker.history.transactions[0]!.state).toBe('committed');
			expect(sendEmail).not.toBeCalled();
		});

		it('refuses the comment when the database finds fewer users than mentioned ids in several letter cases', async () => {
			vi.spyOn(UsersService.prototype, 'readOne').mockResolvedValue({ id: senderId });
			// Same user found for both writings, or one of two users differing in letter case hidden from the author
			const readUsers = vi.spyOn(UsersService.prototype, 'readMany').mockResolvedValue([{ id: mentionedId }]);
			const sendEmail = vi.spyOn(NotificationsService.prototype, 'sendEmail').mockResolvedValue();
			tracker.on.insert('directus_activity').response([1]);

			const service = new ActivityService({
				knex: db,
				schema: testSchema,
				accountability: { user: senderId, role: null, admin: true },
			});

			await expect(
				service.createOne({ ...comment, comment: `Hello @${mentionedId} @${mentionedId.toUpperCase()}` })
			).rejects.toBeInstanceOf(ForbiddenException);

			expect(readUsers).toBeCalledWith([mentionedId, mentionedId.toUpperCase()], expect.anything());
			expect(tracker.history.transactions[0]!.state).toBe('rolled back');
			expect(sendEmail).not.toBeCalled();
		});

		it('reads the mentioned users permissions within the comment transaction', async () => {
			vi.spyOn(UsersService.prototype, 'readOne').mockResolvedValue({ id: senderId });
			vi.spyOn(UsersService.prototype, 'readMany').mockResolvedValue([{ id: mentionedId }]);
			vi.spyOn(UsersService.prototype, 'readByQuery').mockResolvedValue([]);
			vi.spyOn(NotificationsService.prototype, 'sendEmail').mockResolvedValue();

			tracker.on.insert('directus_activity').response([1]);
			tracker.on.insert('directus_notifications').response([1]);

			const service = new ActivityService({
				knex: db,
				schema: testSchema,
				accountability: { user: senderId, role: null, admin: true },
			});

			await service.createOne(comment);

			expect(getPermissions).toBeCalledWith(
				expect.anything(),
				expect.anything(),
				expect.objectContaining({ isTransaction: true })
			);
		});

		it('saves the comment without notifying a mentioned user whose notification cannot be prepared', async () => {
			vi.spyOn(UsersService.prototype, 'readOne').mockResolvedValue({ id: senderId });
			vi.spyOn(UsersService.prototype, 'readMany').mockResolvedValue([{ id: mentionedId }]);
			vi.spyOn(UsersService.prototype, 'readByQuery').mockResolvedValue([]);
			vi.mocked(getPermissions).mockRejectedValueOnce(new Error('broken permission rule'));
			const sendEmail = vi.spyOn(NotificationsService.prototype, 'sendEmail').mockResolvedValue();

			tracker.on.insert('directus_activity').response([1]);

			const service = new ActivityService({
				knex: db,
				schema: testSchema,
				accountability: { user: senderId, role: null, admin: true },
			});

			await expect(service.createOne(comment)).resolves.toBe(1);

			expect(tracker.history.insert.map((query) => query.sql)).toEqual([expect.stringContaining('directus_activity')]);
			expect(tracker.history.transactions[0]!.state).toBe('committed');
			expect(sendEmail).not.toBeCalled();
		});

		it('saves the notifications of several mentions whatever the batch mutation limit', async () => {
			const otherId = '5b1a2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
			vi.spyOn(UsersService.prototype, 'readOne').mockResolvedValue({ id: senderId });
			vi.spyOn(UsersService.prototype, 'readMany').mockResolvedValue([{ id: mentionedId }, { id: otherId }]);
			vi.spyOn(UsersService.prototype, 'readByQuery').mockResolvedValue([]);
			const sendEmail = vi.spyOn(NotificationsService.prototype, 'sendEmail').mockResolvedValue();

			tracker.on.insert('directus_activity').response([1]);
			tracker.on.insert('directus_notifications').response([1]);

			const service = new ActivityService({
				knex: db,
				schema: testSchema,
				accountability: { user: senderId, role: null, admin: true },
			});

			const limit = env['MAX_BATCH_MUTATION'];
			env['MAX_BATCH_MUTATION'] = 1;

			try {
				await expect(service.createOne({ ...comment, comment: `Hello @${mentionedId} @${otherId}` })).resolves.toBe(1);
			} finally {
				env['MAX_BATCH_MUTATION'] = limit;
			}

			expect(sendEmail).toBeCalledTimes(2);
		});
	});
});

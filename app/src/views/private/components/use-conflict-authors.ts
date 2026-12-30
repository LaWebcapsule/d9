import api from '@/api';
import { useFieldsStore } from '@/stores/fields';
import { EditConflict, ItemRef, canReadAllItems, getItemId } from '@/utils/edit-conflicts';
import { localizedFormatDistance } from '@/utils/localized-format-distance';
import { userName } from '@/utils/user-name';
import { User } from '@wbce-d9/types';
import { getEndpoint } from '@wbce-d9/utils';
import { uniqBy } from 'lodash';
import { Ref, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ConflictAuthor } from './conflict-presentation';

type LastChange = { user?: string; timestamp?: string; deleted?: boolean };

/**
 * Who changed the items of the conflicts last and when, as far as the user is allowed to know
 */
export function useConflictAuthors(conflicts: Ref<EditConflict[]>) {
	const { t } = useI18n();
	const fieldsStore = useFieldsStore();

	const lastChanges = ref<Record<string, LastChange>>({});
	const users = ref<Record<string, Partial<User>>>({});

	watch(conflicts, loadLastChanges, { immediate: true });

	return { getChangedBy, isDeleted };

	/** Whether the item is known to have been deleted, otherwise it may only be hidden from the user */
	function isDeleted(item: ItemRef) {
		return !!lastChanges.value[getItemId(item)]?.deleted;
	}

	function getChangedBy({ item, isLink }: ConflictAuthor) {
		const lastChange = lastChanges.value[getItemId(item)];

		if (!lastChange?.timestamp) return null;

		// An invalid date stored in the database can't be formatted
		const timestamp = new Date(lastChange.timestamp);
		if (Number.isNaN(timestamp.getTime())) return null;

		const user = lastChange.user ? users.value[lastChange.user] : undefined;

		// Deleting a link doesn't delete the item the group is named after
		return t(lastChange.deleted && !isLink ? 'edit_conflicts.deleted_by' : 'edit_conflicts.changed_by', {
			user: user ? userName(user) : t('unknown_user'),
			time: localizedFormatDistance(timestamp, new Date(), { addSuffix: true }),
		});
	}

	async function loadLastChanges(conflicts: EditConflict[]) {
		const loaded = await Promise.all(
			uniqBy(conflicts, getItemId).map(async (conflict) => {
				// The API doesn't tell whether an item is gone or only hidden from the user, the activity might
				if (conflict.type === 'unavailable') {
					const deletion = conflict.key === null ? {} : await getDeletion(conflict);
					return [getItemId(conflict), deletion] as const;
				}

				const lastChange = await getLastChangeFromItem(conflict);

				if (!lastChange.user || !lastChange.timestamp) {
					Object.assign(lastChange, { ...(await getLastChangeFromActivity(conflict)), ...lastChange });
				}

				return [getItemId(conflict), lastChange] as const;
			})
		);

		lastChanges.value = Object.fromEntries(loaded);

		await loadUsers(loaded.map(([_id, lastChange]) => lastChange.user));
	}

	async function getLastChangeFromItem(conflict: EditConflict): Promise<LastChange> {
		const fields = fieldsStore.getFieldsForCollection(conflict.collection);
		const userField = fields.find((field) => field.meta?.special?.includes('user-updated'))?.field;
		const dateField = fields.find((field) => field.meta?.special?.includes('date-updated'))?.field;
		const primaryKeyField = fieldsStore.getPrimaryKeyFieldForCollection(conflict.collection)?.field;

		if ((!userField && !dateField) || !primaryKeyField) return {};

		try {
			const response = await api.get(getEndpoint(conflict.collection), {
				params: {
					filter: { [primaryKeyField]: { _eq: conflict.key } },
					fields: [userField, dateField].filter((field) => field),
					limit: 1,
				},
			});

			// Singletons are returned as a single item
			const item = Array.isArray(response.data.data) ? response.data.data[0] : response.data.data;

			return {
				...(userField && item?.[userField] ? { user: String(item[userField]) } : {}),
				...(dateField && item?.[dateField] ? { timestamp: item[dateField] } : {}),
			};
		} catch {
			return {};
		}
	}

	async function getDeletion(conflict: EditConflict): Promise<LastChange> {
		const deletion = await getLatestActivity(conflict, ['delete']);
		return deletion ? { deleted: true, ...deletion } : {};
	}

	async function getLastChangeFromActivity(conflict: EditConflict): Promise<LastChange> {
		// The latest activity the user can see is only the latest one when nothing is hidden from them
		if (!canReadAllItems('directus_activity')) return {};

		return (await getLatestActivity(conflict, ['create', 'update', 'delete'])) ?? {};
	}

	/** `null` when there's no such activity, or it can't be read */
	async function getLatestActivity(conflict: EditConflict, actions: string[]): Promise<LastChange | null> {
		try {
			const response = await api.get('/activity', {
				params: {
					filter: {
						collection: { _eq: conflict.collection },
						item: { _eq: String(conflict.key) },
						action: { _in: actions },
					},
					sort: ['-id'],
					fields: ['user', 'timestamp'],
					limit: 1,
				},
			});

			const activity = response.data.data[0];
			if (!activity) return null;

			return {
				...(activity.user ? { user: String(activity.user) } : {}),
				...(activity.timestamp ? { timestamp: activity.timestamp } : {}),
			};
		} catch {
			return null;
		}
	}

	async function loadUsers(userIds: (string | undefined)[]) {
		const ids = [...new Set(userIds.filter((id): id is string => !!id))].filter((id) => !(id in users.value));

		if (ids.length === 0) return;

		try {
			const response = await api.get('/users', {
				params: { filter: { id: { _in: ids } }, fields: ['id', 'first_name', 'last_name', 'email'] },
			});

			for (const user of response.data.data) users.value[user.id] = user;
		} catch {
			// Without permission to read users, the change is shown without a name
		}
	}
}

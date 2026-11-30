import { useFieldsStore } from '@/stores/fields';
import { usePermissionsStore } from '@/stores/permissions';
import { useRelationsStore } from '@/stores/relations';
import { useUserStore } from '@/stores/user';
import { sha256Digest } from '@wbce-d9/utils';
import { cloneDeep, isPlainObject, pick } from 'lodash';
import { InjectionKey, getCurrentInstance, inject, provide } from 'vue';

/**
 * Reserved key for information about a change that is not part of the item itself, currently only `onlyIf`
 */
export const META_KEY = '$__meta';

export const DETECT_CONFLICTS: InjectionKey<boolean> = Symbol('detect-conflicts');

/**
 * Let the relational interfaces and item drawers below the current component add the conditions for detecting
 * conflicting changes to their edits. Only for pages that show the reported conflicts.
 */
export function provideDetectConflicts(detectConflicts: boolean) {
	if (getCurrentInstance()) provide(DETECT_CONFLICTS, detectConflicts);
}

/**
 * Whether the edits made here end up in a save that shows the reported conflicts. Off by default, eg. for
 * extensions that render relational interfaces and save on their own.
 */
export function useDetectConflicts(): boolean {
	return getCurrentInstance() ? inject(DETECT_CONFLICTS, false) : false;
}

/**
 * Conditions the current values have to meet for a change to be saved, by field. The API only saves when
 * the SHA-256 digest of the current value is the same.
 */
export type OnlyIf = Record<string, { _sha256: string }>;

/**
 * Conflict as reported by the API in a 409 CONFLICT response
 */
export type EditConflict = {
	collection: string;
	key: string | number;
	action: 'update' | 'delete';
	/**
	 * `unavailable`: the item doesn't exist anymore or can't be read anymore, the API doesn't tell which
	 */
	type: 'changed' | 'unavailable';
	field?: string;
	current?: unknown;
};

/**
 * `mine` keeps the local change (update / delete / restore the row), `theirs` accepts the current state
 */
export type ConflictChoice = 'mine' | 'theirs';

/**
 * Conditions with the digests of the original values of the given fields, the API compares them with the
 * current values before saving
 */
export function getOnlyIf(collection: string, original: Record<string, any>, fields: string[]): OnlyIf {
	// Nothing to base conditions on, don't touch the stores
	if (!fields.some((field) => field in original)) return {};

	const fieldsStore = useFieldsStore();
	const primaryKeyField = fieldsStore.getPrimaryKeyFieldForCollection(collection)?.field;

	const onlyIf: OnlyIf = {};

	for (const field of fields) {
		if (field.startsWith('$') || field === primaryKeyField || !(field in original)) continue;

		const fieldInfo = fieldsStore.getField(collection, field);
		if (!fieldInfo || fieldInfo.type === 'alias') continue;

		// A related item the user isn't allowed to read is loaded as `null`, like an empty relation. Its hash
		// would never match the stored foreign key.
		if (original[field] === null && !canReadAllRelatedItems(collection, field, original)) continue;

		onlyIf[field] = { _sha256: sha256Digest(getStoredValue(collection, field, original[field])) };
	}

	return onlyIf;
}

/**
 * Add the conditions for the edited fields of an item, with the digests of the values the edits are based on.
 * Conditions that already exist are kept: they belong to the values the user saw when starting to edit.
 */
export function withOnlyIf(collection: string, original: Record<string, any>, edits: Record<string, any>) {
	const { [META_KEY]: meta, ...values } = edits;
	const fields = Object.keys(values).filter((field) => !field.startsWith('$'));

	const onlyIf: OnlyIf = pick({ ...getOnlyIf(collection, original, fields), ...(meta?.onlyIf ?? {}) }, fields);

	return Object.keys(onlyIf).length > 0 ? { ...values, [META_KEY]: { onlyIf } } : values;
}

function canReadAllRelatedItems(collection: string, field: string, item: Record<string, any>) {
	const relation = useRelationsStore().getRelationForField(collection, field);

	if (relation?.collection !== collection || relation.field !== field) return true;

	const relatedCollection =
		relation.related_collection ??
		(relation.meta?.one_collection_field ? item[relation.meta.one_collection_field] : null);

	if (!relatedCollection) return true;

	return canReadAllItems(relatedCollection);
}

/**
 * Whether the user can read every item of a collection, so nothing is hidden from them
 */
export function canReadAllItems(collection: string) {
	if (useUserStore().isAdmin) return true;

	const permission = usePermissionsStore().getPermissionsForUser(collection, 'read');

	return !!permission && Object.keys(permission.permissions ?? {}).length === 0;
}

/**
 * Many-to-one values can be loaded as nested objects, the API compares the stored foreign key
 */
function getStoredValue(collection: string, field: string, value: unknown) {
	if (!isPlainObject(value)) return value;

	const relation = useRelationsStore().getRelationForField(collection, field);

	if (relation?.collection !== collection || relation.field !== field || !relation.related_collection) return value;

	const relatedPrimaryKeyField = useFieldsStore().getPrimaryKeyFieldForCollection(relation.related_collection)?.field;

	return relatedPrimaryKeyField ? (value as Record<string, any>)[relatedPrimaryKeyField] : value;
}

/**
 * An item to delete with the conditions for deleting it, or only its key when there aren't any
 */
export function withDeleteConditions(
	collection: string,
	primaryKeyField: string,
	original: Record<string, any> | undefined,
	key: string | number
): string | number | Record<string, any> {
	const onlyIf = original ? getOnlyIf(collection, original, Object.keys(original)) : {};

	return Object.keys(onlyIf).length > 0 ? { [primaryKeyField]: key, [META_KEY]: { onlyIf } } : key;
}

/**
 * The primary key of an entry of the items to delete
 */
export function getDeleteKey(entry: unknown, primaryKeyField: string): string | number {
	return isPlainObject(entry) ? (entry as Record<string, any>)[primaryKeyField] : (entry as string | number);
}

/**
 * Remove all conditions, eg. when the edits are saved as a new item
 */
export function stripMeta<T>(value: T): T {
	if (Array.isArray(value)) return value.map(stripMeta) as T;
	if (!isPlainObject(value)) return value;

	const result: Record<string, any> = {};

	for (const [key, child] of Object.entries(value as Record<string, any>)) {
		if (key === META_KEY) continue;

		// Items to delete with conditions are only their primary key without them
		result[key] =
			key === 'delete' && Array.isArray(child)
				? child.map((entry) => (isPlainObject(entry) && META_KEY in entry ? Object.values(stripMeta(entry))[0] : entry))
				: stripMeta(child);
	}

	return result as T;
}

type Visitor = {
	/** `parent` is the item that contains a many-to-one item, and the field it is in */
	item?: (collection: string, item: Record<string, any>, parent?: { item: Record<string, any>; field: string }) => void;
	alterations?: (collection: string, alterations: Record<string, any>) => void;
};

/**
 * Call the visitor for every (nested) item and o2m alterations object in an edits payload
 */
export function walkEdits(
	collection: string,
	item: Record<string, any>,
	visitor: Visitor,
	parent?: { item: Record<string, any>; field: string }
) {
	const relationsStore = useRelationsStore();

	visitor.item?.(collection, item, parent);

	for (const [field, value] of Object.entries(item)) {
		if (field.startsWith('$') || !value || typeof value !== 'object') continue;

		for (const relation of relationsStore.getRelationsForField(collection, field)) {
			if (relation.related_collection === collection && relation.meta?.one_field === field) {
				const children = Array.isArray(value) ? value : [...(value.create ?? []), ...(value.update ?? [])];

				if (!Array.isArray(value)) visitor.alterations?.(relation.collection, value);

				for (const child of children) {
					if (isPlainObject(child)) walkEdits(relation.collection, child, visitor);
				}
			} else if (relation.collection === collection && relation.field === field && isPlainObject(value)) {
				const relatedCollection =
					relation.related_collection ??
					(relation.meta?.one_collection_field ? item[relation.meta.one_collection_field] : null);

				if (relatedCollection) walkEdits(relatedCollection, value, visitor, { item, field });
			}
		}
	}
}

/**
 * Apply the choices for the reported conflicts to the edits, so they can be saved again. Returns the
 * changed edits and the conditions to use for the root item.
 */
export function resolveEditConflicts(options: {
	collection: string;
	primaryKey: string | number;
	edits: Record<string, any>;
	rootOnlyIf: OnlyIf;
	conflicts: EditConflict[];
	choices: ConflictChoice[];
}): { edits: Record<string, any>; rootOnlyIf: OnlyIf } {
	const { collection, primaryKey, conflicts, choices } = options;
	const fieldsStore = useFieldsStore();

	const edits = cloneDeep(options.edits);
	const rootOnlyIf = { ...options.rootOnlyIf };

	const isSameKey = (a: unknown, b: unknown) => String(a) === String(b);

	conflicts.forEach((conflict, index) => {
		const choice = choices[index] ?? 'mine';
		const primaryKeyField = fieldsStore.getPrimaryKeyFieldForCollection(conflict.collection)?.field;

		if (conflict.collection === collection && isSameKey(conflict.key, primaryKey)) {
			if (conflict.type !== 'changed' || !conflict.field) return;

			applyFieldChoice(edits, rootOnlyIf, conflict.field, choice, conflict.current);
			return;
		}

		if (!primaryKeyField) return;

		const isConflictItem = (item: Record<string, any>) => isSameKey(item[primaryKeyField], conflict.key);

		walkEdits(collection, edits, {
			alterations(childCollection, alterations) {
				if (childCollection !== conflict.collection) return;

				if (conflict.action === 'delete') {
					const entries: unknown[] = alterations.delete ?? [];
					const index = entries.findIndex((entry) => isSameKey(getDeleteKey(entry, primaryKeyField), conflict.key));

					if (index === -1) return;

					// An item that is gone can't be deleted anymore, keeping it is up to the user
					if (choice === 'theirs' || conflict.type === 'unavailable') {
						entries.splice(index, 1);
					} else {
						// Deleting anyway doesn't need a check anymore
						entries[index] = conflict.key;
					}

					return;
				}

				if (conflict.type !== 'unavailable') return;

				const index = (alterations.update ?? []).findIndex(isConflictItem);

				if (index === -1) return;

				const [removed] = alterations.update.splice(index, 1);

				// Restore the item with the local changes
				if (choice === 'mine') {
					const { [primaryKeyField]: _key, [META_KEY]: _meta, ...values } = removed;
					alterations.create = [...(alterations.create ?? []), values];
				}
			},
			item(itemCollection, item, parent) {
				if (conflict.action !== 'update' || itemCollection !== conflict.collection) return;
				if (!isConflictItem(item) || !item[META_KEY]?.onlyIf) return;

				if (conflict.type === 'changed' && conflict.field) {
					applyFieldChoice(item, item[META_KEY].onlyIf, conflict.field, choice, conflict.current);
					return;
				}

				// Many-to-one item that is gone: restore it with the local changes, or leave the relation as it is
				if (conflict.type === 'unavailable' && parent) {
					if (choice === 'mine') {
						delete item[primaryKeyField];
						delete item[META_KEY];
					} else {
						delete parent.item[parent.field];
					}
				}
			},
		});
	});

	return { edits, rootOnlyIf };
}

function applyFieldChoice(
	item: Record<string, any>,
	onlyIf: OnlyIf,
	field: string,
	choice: ConflictChoice,
	current: unknown
) {
	// Their version is already saved, saving it again would only add an activity and a revision
	if (choice === 'theirs') {
		delete item[field];
		delete onlyIf[field];
		return;
	}

	// The save is now based on the current value
	onlyIf[field] = { _sha256: sha256Digest(current) };
}

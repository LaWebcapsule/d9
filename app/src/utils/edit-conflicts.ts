import { useFieldsStore } from '@/stores/fields';
import { usePermissionsStore } from '@/stores/permissions';
import { useRelationsStore } from '@/stores/relations';
import { useUserStore } from '@/stores/user';
import type { Relation } from '@wbce-d9/types';
import { getRelationType, sha256Digest } from '@wbce-d9/utils';
import { cloneDeep, isPlainObject, pick } from 'lodash';
import { InjectionKey, getCurrentInstance, inject, provide } from 'vue';

/**
 * Reserved key for information about a change that is not part of the item itself, currently only `onlyIf`
 */
export const META_KEY = '$__meta';

export const DETECT_CONFLICTS: InjectionKey<boolean> = Symbol('detect-conflicts');

/**
 * The values the item drawers and relational interfaces loaded of the nested items edited on the page. Never saved,
 * only shown when an edited item is gone.
 */
export class LoadedValues {
	private values = new Map<string, Record<string, any>>();

	get(collection: string, key: string | number) {
		return this.values.get(`${collection}:${key}`);
	}

	set(collection: string, key: string | number, values: Record<string, any>) {
		this.values.set(`${collection}:${key}`, values);
	}

	/** Keeps the values that are already there, eg. the ones of an item opened to edit it */
	setIfMissing(collection: string, key: string | number, values: Record<string, any>) {
		if (!this.get(collection, key)) this.set(collection, key, values);
	}
}

const LOADED_VALUES: InjectionKey<LoadedValues> = Symbol('loaded-values');

/**
 * Let the relational interfaces and item drawers below the current component add the conditions for detecting
 * conflicting changes to their edits. Only for pages that show the reported conflicts.
 */
export function provideDetectConflicts(detectConflicts: boolean): LoadedValues {
	const loadedValues = new LoadedValues();
	if (!getCurrentInstance()) return loadedValues;

	provide(DETECT_CONFLICTS, detectConflicts);
	if (detectConflicts) provide(LOADED_VALUES, loadedValues);

	return loadedValues;
}

/**
 * The values loaded of the nested items edited on the page, `null` when the page doesn't show conflicts
 */
export function useLoadedValues(): LoadedValues | null {
	return getCurrentInstance() ? inject(LOADED_VALUES, null) : null;
}

/** Keys from the URL are strings, and big integers can be read back as strings */
export function isSameKey(a: unknown, b: unknown): boolean {
	return String(a) === String(b);
}

/** Whether a conflict is about the item of the page itself. A `null` key is a singleton that is gone. */
export function isRootConflict(
	conflict: { collection: string; key: string | number | null },
	collection: string,
	primaryKey: string | number | null
): boolean {
	if (conflict.collection !== collection) return false;
	return conflict.key === null || (primaryKey !== null && isSameKey(conflict.key, primaryKey));
}

/** Empty conditions: the API only checks that the item still exists, eg. for an item selected in a list */
export function existsCondition(): { [META_KEY]: { onlyIf: OnlyIf } } {
	return { [META_KEY]: { onlyIf: {} } };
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
	/** `null` for a singleton that is gone */
	key: string | number | null;
	action: 'update' | 'delete';
	/**
	 * `unavailable`: the item doesn't exist anymore or can't be read anymore, the API doesn't tell which
	 */
	type: 'changed' | 'unavailable';
	field?: string;
	current?: unknown;
};

/**
 * `mine` keeps the local change (update / delete the row), `theirs` accepts the current state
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

		// The API doesn't return these values as they are stored, and rejects conditions on them
		if (fieldInfo.meta?.special?.some((special) => UNCHECKED_SPECIALS.includes(special))) continue;

		// A related item the user isn't allowed to read is loaded as `null`, like an empty relation. Its hash
		// would never match the stored foreign key.
		if (original[field] === null && !canReadAllRelatedItems(collection, field, original)) continue;

		const value = getStoredValue(collection, field, original);
		if (value === UNKNOWN) continue;

		onlyIf[field] = { _sha256: sha256Digest(value) };
	}

	return onlyIf;
}

/**
 * Fields that the API never returns as they are stored, same as on the API side
 */
const UNCHECKED_SPECIALS = ['conceal', 'hash'];

/**
 * The stored value of a field can't be told from what was loaded
 */
const UNKNOWN = Symbol('unknown');

/**
 * Add the conditions for the edited fields of an item, with the digests of the values the edits are based on.
 * Conditions that already exist are kept: they belong to the values the user saw when starting to edit.
 */
export function withOnlyIf(collection: string, original: Record<string, any>, edits: Record<string, any>) {
	const { [META_KEY]: meta, ...values } = edits;
	const fields = Object.keys(values).filter((field) => !field.startsWith('$'));

	const onlyIf: OnlyIf = pick({ ...getOnlyIf(collection, original, fields), ...(meta?.onlyIf ?? {}) }, fields);

	// Changes to an existing item always check that it still exists, also without conditions on its own fields (eg.
	// when only its nested items were changed). Otherwise the API would create an item that is gone again.
	// A reference to an item without changes (only its primary key) isn't an update of it, unless it asks for that
	// check with empty conditions, like an item selected in a list.
	const primaryKeyField = useFieldsStore().getPrimaryKeyFieldForCollection(collection)?.field;
	const isExisting = !!primaryKeyField && original[primaryKeyField] !== undefined && original[primaryKeyField] !== null;
	const hasChanges = fields.some((field) => field !== primaryKeyField);
	const checksExistence = isPlainObject(meta?.onlyIf) && Object.keys(meta.onlyIf).length === 0;

	return Object.keys(onlyIf).length > 0 || checksExistence || (isExisting && hasChanges)
		? { ...values, [META_KEY]: { onlyIf } }
		: values;
}

/** Conditions for the item a junction row links to, based on its loaded values only if it's still the same item */
export function withRelatedOnlyIf(
	collection: string,
	original: unknown,
	edits: Record<string, any>,
	/** The key of the edited item, when the edits don't contain it */
	key?: unknown
): Record<string, any> {
	const primaryKeyField = useFieldsStore().getPrimaryKeyFieldForCollection(collection)?.field;
	const editedKey = key ?? (primaryKeyField ? edits[primaryKeyField] : undefined);

	const isSameItem =
		!!primaryKeyField &&
		isPlainObject(original) &&
		editedKey !== undefined &&
		editedKey !== null &&
		isSameKey((original as Record<string, any>)[primaryKeyField], editedKey);

	return withOnlyIf(collection, isSameItem ? (original as Record<string, any>) : {}, edits);
}

/**
 * The collection of the item a many-to-one or many-to-any field points to
 */
function getRelatedCollection(relation: Relation, item: Record<string, any>): string | null {
	if (relation.related_collection) return relation.related_collection;

	return relation.meta?.one_collection_field ? item[relation.meta.one_collection_field] ?? null : null;
}

/**
 * The many-to-one or many-to-any relation of a field, if it is one
 */
export function getManyToOneRelation(collection: string, field: string) {
	const relation = useRelationsStore().getRelationForField(collection, field);
	if (!relation) return null;

	const type = getRelationType({ relation, collection, field });

	return type === 'm2o' || type === 'm2a' ? { relation, type } : null;
}

function canReadAllRelatedItems(collection: string, field: string, item: Record<string, any>) {
	const manyToOne = getManyToOneRelation(collection, field);
	const relatedCollection = manyToOne ? getRelatedCollection(manyToOne.relation, item) : null;

	return relatedCollection ? canReadAllItems(relatedCollection) : true;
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
 * Many-to-one and many-to-any values can be loaded as nested objects, the API compares the stored foreign key
 */
function getStoredValue(collection: string, field: string, item: Record<string, any>): unknown {
	const value = item[field];
	if (!isPlainObject(value)) return value;

	const manyToOne = getManyToOneRelation(collection, field);

	// Eg. a JSON field
	if (!manyToOne) return value;

	const relatedCollection = getRelatedCollection(manyToOne.relation, item);
	if (!relatedCollection) return UNKNOWN;

	const relatedPrimaryKeyField = useFieldsStore().getPrimaryKeyFieldForCollection(relatedCollection)?.field;

	// Only some fields of the related item were loaded, eg. for the display template of a list
	if (!relatedPrimaryKeyField || !(relatedPrimaryKeyField in value)) return UNKNOWN;

	const key = value[relatedPrimaryKeyField];

	// Many-to-any keys are stored in a string column
	return manyToOne.type === 'm2a' && key !== null && key !== undefined ? String(key) : key;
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
export function stripMeta(collection: string, edits: Record<string, any>): Record<string, any> {
	const fieldsStore = useFieldsStore();
	const result = cloneDeep(edits);

	walkEdits(collection, result, {
		item(_collection, item) {
			delete item[META_KEY];
		},
		alterations(childCollection, alterations) {
			const primaryKeyField = fieldsStore.getPrimaryKeyFieldForCollection(childCollection)?.field;

			// Items to delete with conditions are only their primary key without them
			if (primaryKeyField && Array.isArray(alterations.delete)) {
				alterations.delete = alterations.delete.map((entry: unknown) => getDeleteKey(entry, primaryKeyField));
			}
		},
	});

	return result;
}

type Visitor = {
	/** `parent` is the item that contains a many-to-one item, and the field it is in */
	item?: (collection: string, item: Record<string, any>, parent?: { item: Record<string, any>; field: string }) => void;
	/** `parentField` is the field of the items that links them to the item the alterations belong to */
	alterations?: (collection: string, alterations: Record<string, any>, parentField: string) => void;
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
			const type = getRelationType({ relation, collection, field });

			if (type === 'o2m') {
				const children = Array.isArray(value) ? value : [...(value.create ?? []), ...(value.update ?? [])];

				if (!Array.isArray(value)) visitor.alterations?.(relation.collection, value, relation.field);

				for (const child of children) {
					if (isPlainObject(child)) walkEdits(relation.collection, child, visitor);
				}
			} else if (type && isPlainObject(value)) {
				const relatedCollection = getRelatedCollection(relation, item);

				if (relatedCollection) walkEdits(relatedCollection, value, visitor, { item, field });
			}
		}
	}
}

/** Whether o2m alterations don't change anything */
export function isEmptyAlterations(value: unknown) {
	if (!isPlainObject(value)) return false;

	const entries = Object.entries(value as Record<string, unknown>);

	return entries.every(
		([key, changes]) => ['create', 'update', 'delete'].includes(key) && Array.isArray(changes) && changes.length === 0
	);
}

function isOneToManyField(collection: string, field: string) {
	return useRelationsStore()
		.getRelationsForField(collection, field)
		.some((relation) => getRelationType({ relation, collection, field }) === 'o2m');
}

/**
 * Remove the new items that only link to the given item, like junction rows
 */
function dropNewLinks(
	collection: string,
	entries: unknown,
	relatedCollection: string,
	isLinkedItem: (item: Record<string, any>) => boolean
) {
	if (!Array.isArray(entries)) return;

	const relationsStore = useRelationsStore();

	for (let index = entries.length - 1; index >= 0; index--) {
		const entry = entries[index];
		if (!isPlainObject(entry)) continue;

		const isLink = Object.entries(entry).some(
			([field, value]) =>
				isPlainObject(value) &&
				isLinkedItem(value) &&
				relationsStore
					.getRelationsForField(collection, field)
					.some((relation) => relation.field === field && relation.related_collection === relatedCollection)
		);

		if (isLink) entries.splice(index, 1);
	}
}

/**
 * Apply the choices for the reported conflicts to the edits, so they can be saved again. Returns the
 * changed edits and the conditions to use for the root item.
 */
export function resolveEditConflicts(options: {
	collection: string;
	/** `null` for a singleton that doesn't exist yet */
	primaryKey: string | number | null;
	edits: Record<string, any>;
	rootOnlyIf: OnlyIf;
	conflicts: EditConflict[];
	choices: ConflictChoice[];
}): { edits: Record<string, any>; rootOnlyIf: OnlyIf } {
	const { collection, primaryKey, conflicts } = options;
	const fieldsStore = useFieldsStore();
	const choices = getReferenceChoices(conflicts, options.choices);

	const edits = cloneDeep(options.edits);
	const rootOnlyIf = { ...options.rootOnlyIf };

	conflicts.forEach((conflict, index) => {
		const choice = choices[index] ?? 'mine';
		const primaryKeyField = fieldsStore.getPrimaryKeyFieldForCollection(conflict.collection)?.field;

		if (isRootConflict(conflict, collection, primaryKey)) {
			if (conflict.type !== 'changed' || !conflict.field) return;

			applyFieldChoice(edits, rootOnlyIf, conflict.field, choice, conflict.current);
			if (choice === 'theirs') dropReferencePartner(conflict.collection, edits, rootOnlyIf, conflict.field);
			return;
		}

		if (!primaryKeyField) return;

		const isConflictItem = (item: Record<string, any>) => isSameKey(item[primaryKeyField], conflict.key);

		walkEdits(collection, edits, {
			alterations(childCollection, alterations, parentField) {
				// A new link to an item that is gone, like one selected in a many-to-many list: nothing to link anymore
				if (conflict.action === 'update' && conflict.type === 'unavailable') {
					dropNewLinks(childCollection, alterations.create, conflict.collection, isConflictItem);
				}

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

				const index = (alterations.update ?? []).findIndex(isConflictItem);

				if (index === -1) return;

				// The item is gone, or someone else removed it from the list or linked it to another item: the changes
				// to it can't be saved
				if (conflict.type === 'unavailable' || (conflict.type === 'changed' && conflict.field === parentField)) {
					alterations.update.splice(index, 1);
				}
			},
			item(itemCollection, item, parent) {
				if (conflict.action !== 'update' || itemCollection !== conflict.collection) return;
				if (!isConflictItem(item) || !item[META_KEY]?.onlyIf) return;

				if (conflict.type === 'changed' && conflict.field) {
					applyFieldChoice(item, item[META_KEY].onlyIf, conflict.field, choice, conflict.current);

					if (choice === 'theirs') {
						dropReferencePartner(conflict.collection, item, item[META_KEY].onlyIf, conflict.field);
					}

					return;
				}

				// Many-to-one item that is gone: the changes to it can't be saved, the relation stays as it is
				if (conflict.type === 'unavailable' && parent) delete parent.item[parent.field];
			},
		});
	});

	// Lists left without any change would still save the item, with its hooks, activity and revision
	walkEdits(collection, edits, {
		item(itemCollection, item) {
			for (const [field, value] of Object.entries(item)) {
				if (isEmptyAlterations(value) && isOneToManyField(itemCollection, field)) delete item[field];
			}
		},
	});

	return { edits, rootOnlyIf };
}

/**
 * The collection field and the item field of a many-to-any reference, if the field is one of them
 */
export function getReferenceFields(
	collection: string,
	field: string
): { collectionField: string; itemField: string } | null {
	const relation = useRelationsStore().relations.find(
		(relation) =>
			relation.collection === collection &&
			relation.meta?.one_collection_field &&
			(relation.field === field || relation.meta.one_collection_field === field)
	);

	return relation?.meta?.one_collection_field
		? { collectionField: relation.meta.one_collection_field, itemField: relation.field }
		: null;
}

/**
 * The collection and the item of a many-to-any reference only make sense together: when both have a conflict,
 * the choice for the collection applies to the item too
 */
function getReferenceChoices(conflicts: EditConflict[], choices: ConflictChoice[]): ConflictChoice[] {
	return conflicts.map((conflict, index) => {
		const choice = choices[index] ?? 'mine';
		const reference = conflict.field ? getReferenceFields(conflict.collection, conflict.field) : null;

		if (!reference || conflict.field !== reference.itemField) return choice;

		const collectionIndex = conflicts.findIndex(
			(other) =>
				other.collection === conflict.collection &&
				isSameKey(other.key, conflict.key) &&
				other.field === reference.collectionField
		);

		return collectionIndex === -1 ? choice : choices[collectionIndex] ?? 'mine';
	});
}

/**
 * Keeping their collection or item of a many-to-any reference keeps their whole reference
 */
function dropReferencePartner(collection: string, item: Record<string, any>, onlyIf: OnlyIf, field: string) {
	const reference = getReferenceFields(collection, field);
	if (!reference) return;

	const partner = field === reference.collectionField ? reference.itemField : reference.collectionField;

	delete item[partner];
	delete onlyIf[partner];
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

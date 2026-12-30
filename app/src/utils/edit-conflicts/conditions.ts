import { useFieldsStore } from '@/stores/fields';
import { usePermissionsStore } from '@/stores/permissions';
import { useUserStore } from '@/stores/user';
import { sha256Digest } from '@wbce-d9/utils';
import { cloneDeep, isPlainObject, mapValues, pick } from 'lodash';
import { META_KEY, type OnlyIf, isSameKey } from './types';
import { getManyToOneRelation, getRelatedCollection, toPrimaryKey, walkEdits } from './walk-edits';

/**
 * Fields that the API never returns as they are stored, same as on the API side
 */
const UNCHECKED_SPECIALS = ['conceal', 'hash'];

/**
 * The stored value of a field can't be told from what was loaded
 */
const UNKNOWN = Symbol('unknown');

/** Empty conditions: the API only checks that the item still exists, eg. for an item selected in a list */
export function existsCondition(): { [META_KEY]: { onlyIf: OnlyIf } } {
	return { [META_KEY]: { onlyIf: {} } };
}

/**
 * The values with only the key of the items that are linked without changing them, see `existsCondition`. For field
 * conditions, filters and validations: they compare the key.
 */
export function unwrapLinks(values: Record<string, any>): Record<string, any> {
	return mapValues(values, (value) => {
		if (!isPlainObject(value) || !(META_KEY in value)) return value;

		const fields = Object.keys(value).filter((field) => field !== META_KEY);
		return fields.length === 1 ? value[fields[0]!] : value;
	});
}

/**
 * Conditions with the digests of the base values of the given fields, the API compares them with the current
 * values before saving
 */
export function getOnlyIf(collection: string, base: Record<string, any>, fields: string[]): OnlyIf {
	// Nothing to base conditions on, don't touch the stores
	if (!fields.some((field) => field in base)) return {};

	const fieldsStore = useFieldsStore();
	const primaryKeyField = fieldsStore.getPrimaryKeyFieldForCollection(collection)?.field;

	const onlyIf: OnlyIf = {};

	for (const field of fields) {
		if (field.startsWith('$') || field === primaryKeyField || !(field in base)) continue;

		const fieldInfo = fieldsStore.getField(collection, field);
		if (!fieldInfo || fieldInfo.type === 'alias') continue;

		// The API doesn't return these values as they are stored, and rejects conditions on them
		if (fieldInfo.meta?.special?.some((special) => UNCHECKED_SPECIALS.includes(special))) continue;

		// A related item the user isn't allowed to read is loaded as `null`, like an empty relation. Its digest
		// would never match the stored foreign key.
		if (base[field] === null && !canReadAllRelatedItems(collection, field, base)) continue;

		const value = getStoredValue(collection, field, base);
		if (value === UNKNOWN) continue;

		onlyIf[field] = { _sha256: sha256Digest(value) };
	}

	return onlyIf;
}

/**
 * Add the conditions for the edited fields of an item, with the digests of the base values of the edits.
 * Conditions that already exist are kept: they belong to the values the user saw when starting to edit.
 */
export function withOnlyIf(collection: string, base: Record<string, any>, edits: Record<string, any>) {
	const { [META_KEY]: meta, ...values } = edits;
	const fields = Object.keys(values).filter((field) => !field.startsWith('$'));

	const onlyIf: OnlyIf = pick({ ...getOnlyIf(collection, base, fields), ...(meta?.onlyIf ?? {}) }, fields);

	// Changes to an existing item always check that it still exists, also without conditions on its own fields (eg.
	// when only its nested items were changed). Otherwise the API would create an item that is gone again.
	// A reference to an item without changes (only its primary key) isn't an update of it, unless it asks for that
	// check with empty conditions, like an item selected in a list.
	const primaryKeyField = useFieldsStore().getPrimaryKeyFieldForCollection(collection)?.field;
	const isExisting = !!primaryKeyField && base[primaryKeyField] !== undefined && base[primaryKeyField] !== null;
	const hasChanges = fields.some((field) => field !== primaryKeyField);
	const checksExistence = isPlainObject(meta?.onlyIf) && Object.keys(meta.onlyIf).length === 0;

	return Object.keys(onlyIf).length > 0 || checksExistence || (isExisting && hasChanges)
		? { ...values, [META_KEY]: { onlyIf } }
		: values;
}

/**
 * Conditions for the item a junction row links to, based on its loaded values only if it's still the same item
 */
export function withRelatedOnlyIf(
	collection: string,
	base: unknown,
	edits: Record<string, any>,
	/** The key of the edited item, when the edits don't contain it */
	key?: unknown
): Record<string, any> {
	const primaryKeyField = useFieldsStore().getPrimaryKeyFieldForCollection(collection)?.field;
	const editedKey = key ?? (primaryKeyField ? edits[primaryKeyField] : undefined);

	const isSameItem =
		!!primaryKeyField &&
		isPlainObject(base) &&
		editedKey !== undefined &&
		editedKey !== null &&
		isSameKey((base as Record<string, any>)[primaryKeyField], editedKey);

	return withOnlyIf(collection, isSameItem ? (base as Record<string, any>) : {}, edits);
}

/**
 * An item to delete with the conditions for deleting it, or only its key when there aren't any
 */
export function withDeleteConditions(
	collection: string,
	primaryKeyField: string,
	base: Record<string, any> | undefined,
	key: string | number
): string | number | Record<string, any> {
	const onlyIf = base ? getOnlyIf(collection, base, Object.keys(base)) : {};

	return Object.keys(onlyIf).length > 0 ? { [primaryKeyField]: key, [META_KEY]: { onlyIf } } : key;
}

/**
 * Remove all conditions, eg. when the edits are saved as a new item
 */
export function stripMeta(collection: string, edits: Record<string, any>): Record<string, any> {
	const fieldsStore = useFieldsStore();
	const result = cloneDeep(unwrapLinks(edits));

	walkEdits(collection, result, {
		item(_collection, item) {
			delete item[META_KEY];
		},
		alterations(childCollection, alterations) {
			const primaryKeyField = fieldsStore.getPrimaryKeyFieldForCollection(childCollection)?.field;

			// Items to delete with conditions are only their primary key without them
			if (primaryKeyField && Array.isArray(alterations.delete)) {
				alterations.delete = alterations.delete.map((entry: unknown) => toPrimaryKey(entry, primaryKeyField));
			}
		},
	});

	return result;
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

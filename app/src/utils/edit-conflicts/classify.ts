import { useFieldsStore } from '@/stores/fields';
import { useRelationsStore } from '@/stores/relations';
import { findLast, isPlainObject, omit } from 'lodash';
import type { LoadedValues } from './context';
import { type EditConflict, type ItemRef, META_KEY, getItemId, isSameKey } from './types';
import { getManyToOneRelation, toPrimaryKey, walkEdits } from './walk-edits';

/** A field that links items: a many-to-one field, or the list of the item that has it */
export type LinkingField = { collection: string; field: string };

export type EditList = LinkingField & {
	/** The field of the items in the list that links them to the item that has it */
	parentField: string;
	isRootList: boolean;
	/** Whether the item is an existing one that is changed in the list */
	isUpdate: boolean;
};

/** A nested item of the edits, and where it is in them */
export type EditEntry = {
	collection: string;
	key: string | number;
	edits: Record<string, any>;
	/** The list the item is in */
	list: EditList | null;
	/** The item that contains it in a many-to-one field, and the list that item is in */
	parent: (LinkingField & { list: EditList | null }) | null;
};

/** The nested items of the edits that have a key, by item id. The same item can be in them more than once. */
export type EditIndex = Map<string, EditEntry[]>;

/**
 * What a conflict means for the edits:
 *
 * - `field`: someone else changed a field that was changed here, of the item of the page (`root`) or a nested item
 * - `root-gone`: the item of the page is gone, nothing can be saved
 * - `nested-gone`: the changes to a nested item can't be saved anymore: it's gone (`unavailable`), someone else
 *   removed it from the list it was changed in (`removed-from-list`), or linked another item in the many-to-one field
 *   it was changed in (`unlinked`)
 * - `delete-changed`: someone else changed an item that is deleted here
 * - `delete-gone`: an item that is deleted here is gone already
 * - `link-to-gone`: someone else's change only cleared a link because the linked item is gone, which is its own
 *   `nested-gone` conflict
 * - `same-link`: someone else linked the same item, there's nothing to choose
 */
export type ConflictKind =
	| { kind: 'field'; root: boolean }
	| { kind: 'root-gone' }
	| { kind: 'nested-gone'; reason: 'unavailable' | 'removed-from-list' | 'unlinked'; item: ItemRef }
	| { kind: 'delete-changed' }
	| { kind: 'delete-gone' }
	| { kind: 'link-to-gone' }
	| { kind: 'same-link' };

/** The many-to-one field of a conflict, with the collection and primary key field of the items it links */
export type ManyToOneTarget = { collection: string; primaryKeyField: string };

/** Whether a conflict is about the item of the page itself. A `null` key is a singleton that is gone. */
export function isRootConflict(conflict: ItemRef, collection: string, primaryKey: string | number | null): boolean {
	if (conflict.collection !== collection) return false;
	return conflict.key === null || (primaryKey !== null && isSameKey(conflict.key, primaryKey));
}

/**
 * The many-to-one field of a conflict, if it is one. Many-to-any references are chosen field by field.
 */
export function getManyToOneTarget(conflict: { collection: string; field?: string | null }): ManyToOneTarget | null {
	if (!conflict.field) return null;

	const manyToOne = getManyToOneRelation(conflict.collection, conflict.field);
	const collection = manyToOne?.type === 'm2o' ? manyToOne.relation.related_collection : null;
	if (!collection) return null;

	const primaryKeyField = useFieldsStore().getPrimaryKeyFieldForCollection(collection)?.field;

	return primaryKeyField ? { collection, primaryKeyField } : null;
}

/**
 * The key of a many-to-one value, and the changes made to the related item, without the conditions
 */
export function getRelatedVersion(value: unknown, primaryKeyField: string) {
	const key = toPrimaryKey(value, primaryKeyField) ?? null;
	return { key, edits: isPlainObject(value) ? omit(value as Record<string, any>, META_KEY) : {} };
}

export type ConflictAnalysis = ReturnType<typeof analyzeConflicts>;

/**
 * Tells what the reported conflicts mean for the edits. Used both to resolve them and to show them.
 */
export function analyzeConflicts(options: {
	collection: string;
	/** `null` for a singleton that doesn't exist yet */
	primaryKey: string | number | null;
	edits: Record<string, any>;
	conflicts: EditConflict[];
	loadedValues: LoadedValues | null;
}) {
	const { collection, primaryKey, edits, conflicts, loadedValues } = options;
	const index = indexEdits(collection, edits);

	return { index, classify, isRoot, findEntries, getMyValue, isEditedInRootList };

	function classify(conflict: EditConflict): ConflictKind {
		if (conflict.action === 'delete') {
			return conflict.type === 'unavailable' ? { kind: 'delete-gone' } : { kind: 'delete-changed' };
		}

		if (conflict.type === 'unavailable') {
			return isRoot(conflict) ? { kind: 'root-gone' } : { kind: 'nested-gone', reason: 'unavailable', item: conflict };
		}

		if (isLinkToGoneItem(conflict)) return { kind: 'link-to-gone' };
		if (isLinkToSameItem(conflict)) return { kind: 'same-link' };

		const unlinked = getUnlinkedItem(conflict);
		if (unlinked) return { kind: 'nested-gone', reason: 'unlinked', item: unlinked };

		if (isRoot(conflict)) return { kind: 'field', root: true };

		if (isEditedInList(conflict, conflict.field, false)) {
			return { kind: 'nested-gone', reason: 'removed-from-list', item: conflict };
		}

		return { kind: 'field', root: false };
	}

	function isRoot(conflict: ItemRef) {
		return isRootConflict(conflict, collection, primaryKey);
	}

	/** Where the item is in the edits */
	function findEntries(item: ItemRef): EditEntry[] {
		return item.key === null ? [] : index.get(getItemId(item)) ?? [];
	}

	/** The value of the field of the conflict in the edits */
	function getMyValue(conflict: EditConflict) {
		const field = conflict.field;
		if (!field) return undefined;
		if (isRoot(conflict)) return edits[field];

		const edited = findLast(findEntries(conflict), (entry) => field in entry.edits);
		if (edited) return edited.edits[field];

		// Only known for the lists of this item: the edits keep the item linked to this item
		return isEditedInRootList(conflict, field) ? primaryKey : undefined;
	}

	/** Whether the item is an existing one changed in a list of the item of the page, that links it with the field */
	function isEditedInRootList(item: ItemRef, parentField: string) {
		return isEditedInList(item, parentField, true);
	}

	function isEditedInList(item: ItemRef, parentField: string, rootListOnly: boolean) {
		return findEntries(item).some(
			(entry) =>
				entry.list?.isUpdate && entry.list.parentField === parentField && (!rootListOnly || entry.list.isRootList)
		);
	}

	/**
	 * A link that someone else's change only cleared because the linked item is gone
	 */
	function isLinkToGoneItem(conflict: EditConflict & { type: 'changed' }) {
		if (conflict.current !== null && conflict.current !== undefined) return false;

		const target = getManyToOneTarget(conflict);
		if (!target) return false;

		const mine = getRelatedVersion(getMyValue(conflict), target.primaryKeyField);

		return (
			mine.key !== null &&
			conflicts.some(
				(other) =>
					other.type === 'unavailable' && other.collection === target.collection && isSameKey(other.key, mine.key)
			)
		);
	}

	function isLinkToSameItem(conflict: EditConflict & { type: 'changed' }) {
		const target = getManyToOneTarget(conflict);
		if (!target) return false;

		const theirs = getRelatedVersion(conflict.current, target.primaryKeyField).key;
		const mine = getRelatedVersion(getMyValue(conflict), target.primaryKeyField).key;

		return theirs !== null && mine !== null && isSameKey(theirs, mine);
	}

	/**
	 * Someone else changed a many-to-one field whose related item was changed here, without linking another item
	 * here: the changed item isn't linked anymore
	 */
	function getUnlinkedItem(conflict: EditConflict & { type: 'changed' }): ItemRef | null {
		if (conflict.key === null) return null;

		const target = getManyToOneTarget(conflict);
		const mine = getMyValue(conflict);
		if (!target || !isPlainObject(mine)) return null;

		const loaded = loadedValues?.get(conflict.collection, conflict.key)?.[conflict.field];
		if (loaded === undefined) return null;

		const loadedKey = getRelatedVersion(loaded, target.primaryKeyField).key;
		const myKey = getRelatedVersion(mine, target.primaryKeyField).key;

		return loadedKey !== null && myKey !== null && isSameKey(loadedKey, myKey)
			? { collection: target.collection, key: myKey }
			: null;
	}
}

/** The nested items of the edits that have a key, and where they are in them */
export function indexEdits(collection: string, edits: Record<string, any>): EditIndex {
	const fieldsStore = useFieldsStore();
	const relationsStore = useRelationsStore();

	const index: EditIndex = new Map();
	const collections = new Map<Record<string, any>, string>();
	const lists = new Map<Record<string, any>, EditList>();

	walkEdits(collection, edits, {
		alterations(itemCollection, alterations, parentField) {
			const relation = relationsStore.relations.find(
				(relation) => relation.collection === itemCollection && relation.field === parentField
			);

			if (!relation?.related_collection || !relation.meta?.one_field) return;

			const list = {
				collection: relation.related_collection,
				field: relation.meta.one_field,
				parentField,
				isRootList: Object.values(edits).includes(alterations),
			};

			for (const entry of alterations.create ?? []) {
				if (isPlainObject(entry)) lists.set(entry, { ...list, isUpdate: false });
			}

			for (const entry of alterations.update ?? []) {
				if (isPlainObject(entry)) lists.set(entry, { ...list, isUpdate: true });
			}
		},
		item(itemCollection, item, parent) {
			collections.set(item, itemCollection);

			if (item === edits) return;

			const primaryKeyField = fieldsStore.getPrimaryKeyFieldForCollection(itemCollection)?.field;
			const key = primaryKeyField ? item[primaryKeyField] : undefined;
			if (key === undefined || key === null) return;

			const parentCollection = parent ? collections.get(parent.item) : undefined;

			const entry: EditEntry = {
				collection: itemCollection,
				key,
				edits: item,
				list: lists.get(item) ?? null,
				parent:
					parent && parentCollection
						? { collection: parentCollection, field: parent.field, list: lists.get(parent.item) ?? null }
						: null,
			};

			const id = getItemId(entry);
			index.set(id, [...(index.get(id) ?? []), entry]);
		},
	});

	return index;
}

import { useCollectionsStore } from '@/stores/collections';
import { useFieldsStore } from '@/stores/fields';
import { useRelationsStore } from '@/stores/relations';
import {
	ConflictChoices,
	ConflictKind,
	EditConflict,
	EditEntry,
	EditIndex,
	ItemRef,
	LinkingField,
	LoadedValues,
	ManyToOneTarget,
	analyzeConflicts,
	getItemId,
	getManyToOneTarget,
	getRelatedVersion,
	indexEdits,
	isEmptyAlterations,
	resolveEditConflicts,
	toPrimaryKey,
	walkEdits,
} from '@/utils/edit-conflicts';
import { findLast, isPlainObject } from 'lodash';

/** Who changed an item last is shown for the item, or for the link to it when the item is a junction row */
export type ConflictAuthor = { item: ItemRef; isLink: boolean };

export type ConflictGroup = {
	id: string;
	/**
	 * `delete`: an item that was deleted was changed, `delete-unavailable`: an item that was deleted is gone already,
	 * `item-unavailable`: the item itself is gone
	 */
	kind: 'changed' | 'delete' | 'delete-unavailable' | 'item-unavailable';
	item: ItemRef;
	title: string;
	author: ConflictAuthor;
	conflicts: EditConflict[];
};

/** A nested item that was edited, whose changes won't be saved */
export type DroppedItem = {
	id: string;
	key: string | number;
	title: string;
	author: ConflictAuthor;
	/** The item on one line, as the list or the field that links to it shows it */
	summary: { collection: string; template: string; item: Record<string, any> } | null;
	/** The values I changed. The items nested in it are listed on their own. */
	changes: { field: string; name: string; value: string }[];
	/** For an item I only linked, without changing it: the name of the field I linked it in */
	linkingField: string | null;
};

/** A many-to-one field is shown as the related item, through the template the field shows it with */
export type ManyToOneDisplay = ManyToOneTarget & {
	/** `null` when the field has none, the key is always shown */
	template: string | null;
};

/**
 * What the conflicts drawer shows: the conflicts left to choose for, grouped by item, and the changes that won't be
 * saved with the current choices
 */
export function createConflictPresentation(options: {
	collection: string;
	primaryKey: string | number | null;
	edits: Record<string, any>;
	conflicts: EditConflict[];
	loadedValues: LoadedValues | null;
}) {
	const { collection, conflicts, loadedValues } = options;
	const collectionsStore = useCollectionsStore();
	const fieldsStore = useFieldsStore();
	const relationsStore = useRelationsStore();

	const analysis = analyzeConflicts(options);

	const kinds = new Map<EditConflict, ConflictKind>(
		conflicts.map((conflict) => [conflict, analysis.classify(conflict)])
	);

	return { getMyValue: analysis.getMyValue, getDefaultChoices, present };

	/** Keeping the local changes is the default, nothing gets lost by accident. Those to an item that is gone can't be. */
	function getDefaultChoices(): ConflictChoices {
		return new Map(
			conflicts.map((conflict) => [conflict, kinds.get(conflict)?.kind === 'nested-gone' ? 'theirs' : 'mine'] as const)
		);
	}

	function present(choices: ConflictChoices) {
		// The edits as they will be saved with the choices: only the conflicts of the items they still contain are left
		// to choose, the other edited items are listed as not saved
		const resolved = resolveEditConflicts({ ...options, rootOnlyIf: {}, choices }).edits;
		const savedItems = getNestedItems(indexEdits(collection, resolved));

		return { groups: getGroups(savedItems), droppedItems: getDroppedItems(savedItems) };
	}

	function getGroups(savedItems: Map<string, EditEntry>): ConflictGroup[] {
		const groups = new Map<string, ConflictGroup>();

		for (const conflict of conflicts) {
			const kind = kinds.get(conflict)!;
			let groupKind: ConflictGroup['kind'];

			switch (kind.kind) {
				case 'root-gone':
					groupKind = 'item-unavailable';
					break;
				case 'delete-gone':
					groupKind = 'delete-unavailable';
					break;
				case 'delete-changed':
					groupKind = 'delete';
					break;
				case 'field':
					// The changes to the item won't be saved: listed with them
					if (!kind.root && !savedItems.has(getItemId(getListedItem(conflict)))) continue;
					groupKind = 'changed';
					break;
				default:
					// Listed with the changes that won't be saved, or nothing to choose
					continue;
			}

			const id = `${conflict.collection}:${conflict.key}:${conflict.action}:${conflict.type}`;

			if (!groups.has(id)) {
				groups.set(id, {
					id,
					kind: groupKind,
					item: { collection: conflict.collection, key: conflict.key },
					title: analysis.isRoot(conflict)
						? getCollectionName(conflict.collection)
						: getItemTitle(getListedItem(conflict)),
					author: { item: conflict, isLink: isJunction(conflict.collection) },
					conflicts: [],
				});
			}

			groups.get(id)!.conflicts.push(conflict);
		}

		return [...groups.values()];
	}

	function getDroppedItems(savedItems: Map<string, EditEntry>): DroppedItem[] {
		return [...getNestedItems(analysis.index).entries()]
			.filter(([id]) => !savedItems.has(id))
			.flatMap(([id, { collection, key, edits }]) => {
				const item = { collection, key };
				const changes = getFieldChanges(collection, edits);

				// Nothing of its own is lost: the items in it are listed
				if (changes.length === 0 && hasNestedEdits(collection, edits)) return [];

				const isGoneBy = (conflict: EditConflict) => {
					const kind = kinds.get(conflict);
					return kind?.kind === 'nested-gone' && getItemId(getListedItem(kind.item)) === id;
				};

				// Who changed it: its own conflict, or the one that made it gone, like removing its link from a list
				const author: ItemRef =
					conflicts.find((conflict) => getItemId(conflict) === id) ?? conflicts.find(isGoneBy) ?? item;

				return {
					id,
					key,
					title: getItemTitle(item),
					author: { item: author, isLink: isJunction(author.collection) },
					summary: getListSummary(item),
					changes,
					linkingField: changes.length === 0 ? getLinkingFieldName(item) : null,
				};
			});
	}

	/** The nested items with their last changes, without junction rows: the items they link to are listed instead */
	function getNestedItems(index: EditIndex) {
		const items = new Map<string, EditEntry>();

		for (const [id, entries] of index) {
			const entry = entries[entries.length - 1]!;
			if (!isJunction(entry.collection)) items.set(id, entry);
		}

		return items;
	}

	/** Whether the collection links the items of a list to the items it lists */
	function isJunction(collection: string) {
		return relationsStore.relations.some(
			(relation) => relation.collection === collection && !!relation.meta?.junction_field
		);
	}

	/**
	 * The item a conflict is shown for: the item itself, or the item a row of a junction collection links to
	 */
	function getListedItem(item: ItemRef): ItemRef {
		if (!isJunction(item.collection)) return item;

		return getJunctionRelated(item) ?? item;
	}

	/**
	 * For a row of a junction collection of a list of this item: the item it links to, as the edits or the item
	 * drawer have it
	 */
	function getJunctionRelated(row: ItemRef): ItemRef | null {
		if (row.key === null) return null;

		const toParent = relationsStore.relations.find(
			(relation) =>
				relation.collection === row.collection &&
				relation.related_collection === collection &&
				!!relation.meta?.one_field &&
				!!relation.meta?.junction_field
		);

		const junctionField = toParent?.meta?.junction_field;
		if (!junctionField) return null;

		const values = { ...loadedValues?.get(row.collection, row.key), ...analysis.findEntries(row).at(-1)?.edits };

		const toRelated = relationsStore.relations.find(
			(relation) => relation.collection === row.collection && relation.field === junctionField
		);

		const collectionField = toRelated?.meta?.one_collection_field;

		const relatedCollection: string | null =
			toRelated?.related_collection ?? (collectionField ? values[collectionField] : null);

		const primaryKeyField = relatedCollection
			? fieldsStore.getPrimaryKeyFieldForCollection(relatedCollection)?.field
			: null;

		if (!relatedCollection || !primaryKeyField) return null;

		const key = toPrimaryKey(values[junctionField], primaryKeyField);
		if (key === undefined || key === null) return null;

		return { collection: relatedCollection, key };
	}

	function hasNestedEdits(collection: string, edits: Record<string, any>) {
		let hasEdits = false;

		walkEdits(collection, edits, {
			item(_collection, item) {
				if (item !== edits) hasEdits = true;
			},
			alterations(_collection, alterations) {
				if (!isEmptyAlterations(alterations)) hasEdits = true;
			},
		});

		return hasEdits;
	}

	/**
	 * The name of the field the item is linked in: the many-to-one field, or the list, also for an item linked through
	 * a junction row
	 */
	function getLinkingFieldName(item: ItemRef) {
		const entry = findLast(analysis.findEntries(item), (entry) => !!entry.list || !!entry.parent);
		const field = entry ? getLinkingField(entry) : null;
		if (!field) return null;

		return fieldsStore.getField(field.collection, field.field)?.name ?? field.field;
	}

	function getLinkingField(entry: EditEntry): LinkingField | null {
		if (entry.list) return entry.list;
		if (!entry.parent) return null;

		// Linked through a row of a junction collection: the list of the row
		const relation = relationsStore.getRelationForField(entry.parent.collection, entry.parent.field);
		return relation?.meta?.junction_field ? entry.parent.list : entry.parent;
	}

	function getFieldChanges(collection: string, edits: Record<string, any>) {
		const primaryKeyField = fieldsStore.getPrimaryKeyFieldForCollection(collection)?.field;

		return Object.entries(edits).flatMap(([field, value]) => {
			if (field === primaryKeyField || field.startsWith('$') || Array.isArray(value)) return [];

			const name = fieldsStore.getField(collection, field)?.name ?? field;
			if (!isPlainObject(value)) return [{ field, name, value: formatValue(value) }];

			// A list, or an item that is listed on its own because it was changed too
			const target = getManyToOneTarget({ collection, field });
			if (!target) return [];

			const related = getRelatedVersion(value, target.primaryKeyField);

			const changesRelated = Object.keys(related.edits).some(
				(key) => key !== target.primaryKeyField && !key.startsWith('$')
			);

			return related.key === null || changesRelated ? [] : [{ field, name, value: `#${related.key}` }];
		});
	}

	/**
	 * The item as the list of this item or the field that links to it shows it, on one line, with the values the
	 * item drawer or the list loaded
	 */
	function getListSummary(item: ItemRef): DroppedItem['summary'] {
		if (item.key === null) return null;

		const values = loadedValues?.get(item.collection, item.key);
		if (!values) return null;

		// The list of this item the item is in
		const relation = relationsStore.relations.find(
			(relation) =>
				relation.collection === item.collection &&
				relation.related_collection === collection &&
				!!relation.meta?.one_field
		);

		const listField =
			relation?.related_collection && relation.meta?.one_field
				? fieldsStore.getField(relation.related_collection, relation.meta.one_field)
				: null;

		// Otherwise a many-to-one item, as the field that links to it shows it
		const parent = findLast(analysis.findEntries(item), (entry) => !!entry.parent)?.parent;

		const template =
			(listField ? getFieldTemplate(listField.collection, listField.field) : null) ??
			(parent ? getManyToOneDisplay(parent)?.template : null) ??
			getDisplayTemplate(item.collection);

		return template ? { collection: item.collection, template, item: values } : null;
	}

	function getCollectionName(collection: string) {
		return collectionsStore.getCollection(collection)?.name ?? collection;
	}

	function getItemTitle(item: ItemRef) {
		return `${getCollectionName(item.collection)} #${item.key}`;
	}
}

/**
 * How a many-to-one field shows its related item
 */
export function getManyToOneDisplay(conflict: { collection: string; field?: string | null }): ManyToOneDisplay | null {
	const target = getManyToOneTarget(conflict);
	if (!target || !conflict.field) return null;

	const template = getFieldTemplate(conflict.collection, conflict.field) ?? getDisplayTemplate(target.collection);

	return { ...target, template };
}

/** The template a relational field shows its items with, as its interface does */
function getFieldTemplate(collection: string, field: string): string | null {
	const meta = useFieldsStore().getField(collection, field)?.meta;
	return meta?.options?.template ?? meta?.display_options?.template ?? null;
}

function getDisplayTemplate(collection: string): string | null {
	return useCollectionsStore().getCollection(collection)?.meta?.display_template ?? null;
}

export function formatValue(value: unknown) {
	if (value === null || value === undefined) return '';
	if (typeof value === 'string') return value;
	return JSON.stringify(value, null, 2);
}

import { useRelationsStore } from '@/stores/relations';
import type { Relation } from '@wbce-d9/types';
import { getRelationType } from '@wbce-d9/utils';
import { isPlainObject } from 'lodash';

type Visitor = {
	/** `parent` is the item that contains a many-to-one item, and the field it is in */
	item?: (collection: string, item: Record<string, any>, parent?: { item: Record<string, any>; field: string }) => void;
	/** `parentField` is the field of the items that links them to the item the alterations belong to */
	alterations?: (collection: string, alterations: Record<string, any>, parentField: string) => void;
};

/**
 * Call the visitor for every (nested) item and o2m alterations object in the edits. A parent is visited before the
 * items it contains, alterations before the items in them.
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

export function isOneToManyField(collection: string, field: string) {
	return useRelationsStore()
		.getRelationsForField(collection, field)
		.some((relation) => getRelationType({ relation, collection, field }) === 'o2m');
}

/**
 * The collection of the item a many-to-one or many-to-any field points to
 */
export function getRelatedCollection(relation: Relation, item: Record<string, any>): string | null {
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
 * The primary key of a relational value: the key itself, or the item that has it
 */
export function toPrimaryKey(value: unknown, primaryKeyField: string): string | number {
	return isPlainObject(value) ? (value as Record<string, any>)[primaryKeyField] : (value as string | number);
}

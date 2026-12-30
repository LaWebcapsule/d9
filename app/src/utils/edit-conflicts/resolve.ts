import { useFieldsStore } from '@/stores/fields';
import { useRelationsStore } from '@/stores/relations';
import { sha256Digest } from '@wbce-d9/utils';
import { cloneDeep, isPlainObject } from 'lodash';
import { analyzeConflicts } from './classify';
import type { LoadedValues } from './context';
import {
	type ConflictChoice,
	type ConflictChoices,
	type EditConflict,
	META_KEY,
	type OnlyIf,
	getChoice,
	isSameKey,
} from './types';
import {
	getReferenceFields,
	getRelatedCollection,
	isEmptyAlterations,
	isOneToManyField,
	toPrimaryKey,
	walkEdits,
} from './walk-edits';

/**
 * Apply the choices for the reported conflicts to the edits, so they can be saved again. Returns the changed edits
 * and the conditions to use for the item of the page. The changes to a nested item that is gone can't be kept.
 */
export function resolveEditConflicts(options: {
	collection: string;
	/** `null` for a singleton that doesn't exist yet */
	primaryKey: string | number | null;
	edits: Record<string, any>;
	rootOnlyIf: OnlyIf;
	conflicts: EditConflict[];
	choices: ConflictChoices;
	loadedValues: LoadedValues | null;
}): { edits: Record<string, any>; rootOnlyIf: OnlyIf } {
	const { collection, conflicts, choices } = options;
	const analysis = analyzeConflicts(options);
	const edits = cloneDeep(options.edits);
	const rootOnlyIf = { ...options.rootOnlyIf };

	for (const conflict of conflicts) {
		const kind = analysis.classify(conflict);
		const choice: ConflictChoice = kind.kind === 'nested-gone' ? 'theirs' : getChoice(choices, conflict);

		switch (kind.kind) {
			case 'root-gone':
				break;
			case 'delete-gone':
				removeFromDeletes(collection, edits, conflict);
				break;
			case 'delete-changed':
				if (choice === 'theirs') removeFromDeletes(collection, edits, conflict);
				// Deleting anyway doesn't need a check anymore
				else replaceInDeletes(collection, edits, conflict);
				break;
			case 'nested-gone':
				if (kind.reason === 'unavailable') removeGoneItem(collection, edits, conflict);
				else if (kind.reason === 'removed-from-list') removeFromList(collection, edits, conflict);
				else applyFieldChoice(collection, edits, rootOnlyIf, conflict, choice, analysis.isRoot(conflict));
				break;
			default:
				applyFieldChoice(collection, edits, rootOnlyIf, conflict, choice, analysis.isRoot(conflict));
		}
	}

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

function isConflictItem(conflict: EditConflict, item: unknown) {
	const primaryKeyField = useFieldsStore().getPrimaryKeyFieldForCollection(conflict.collection)?.field;

	return (
		!!primaryKeyField && isPlainObject(item) && isSameKey((item as Record<string, any>)[primaryKeyField], conflict.key)
	);
}

/** Change the entry of the item of the conflict in the items to delete, or remove it with `null` */
function updateDeletes(
	collection: string,
	edits: Record<string, any>,
	conflict: EditConflict,
	update: (key: string | number) => string | number | null
) {
	const primaryKeyField = useFieldsStore().getPrimaryKeyFieldForCollection(conflict.collection)?.field;
	if (!primaryKeyField) return;

	walkEdits(collection, edits, {
		alterations(itemCollection, alterations) {
			if (itemCollection !== conflict.collection || !Array.isArray(alterations.delete)) return;

			alterations.delete = alterations.delete.flatMap((entry: unknown) => {
				const key = toPrimaryKey(entry, primaryKeyField);
				if (!isSameKey(key, conflict.key)) return [entry];

				const updated = update(key);
				return updated === null ? [] : [updated];
			});
		},
	});
}

/** An item that can't be deleted anymore, or that the user keeps */
function removeFromDeletes(collection: string, edits: Record<string, any>, conflict: EditConflict) {
	updateDeletes(collection, edits, conflict, () => null);
}

/** Delete the item without conditions */
function replaceInDeletes(collection: string, edits: Record<string, any>, conflict: EditConflict) {
	updateDeletes(collection, edits, conflict, (key) => key);
}

/**
 * The changes to an item that is gone can't be saved: remove its changes, its new links like a selection in a
 * many-to-many list, and the many-to-one fields that change it
 */
function removeGoneItem(collection: string, edits: Record<string, any>, conflict: EditConflict) {
	walkEdits(collection, edits, {
		alterations(itemCollection, alterations) {
			removeNewLinks(itemCollection, alterations.create, conflict);

			if (itemCollection !== conflict.collection || !Array.isArray(alterations.update)) return;

			alterations.update = alterations.update.filter((entry: unknown) => !isConflictItem(conflict, entry));
		},
		item(itemCollection, item, parent) {
			// Only the items that are checked, the API reported the conflict for them
			if (!parent || itemCollection !== conflict.collection || !item[META_KEY]?.onlyIf) return;

			if (isConflictItem(conflict, item)) delete parent.item[parent.field];
		},
	});
}

/**
 * Remove the new items that only link to the item of the conflict, like junction rows
 */
function removeNewLinks(collection: string, entries: unknown, conflict: EditConflict) {
	if (!Array.isArray(entries)) return;

	const relationsStore = useRelationsStore();

	for (let index = entries.length - 1; index >= 0; index--) {
		const entry = entries[index];
		if (!isPlainObject(entry)) continue;

		const isLink = Object.entries(entry).some(
			([field, value]) =>
				isConflictItem(conflict, value) &&
				relationsStore
					.getRelationsForField(collection, field)
					.some((relation) => relation.field === field && getRelatedCollection(relation, entry) === conflict.collection)
		);

		if (isLink) entries.splice(index, 1);
	}
}

/** Someone else removed the item from the list, or linked it to another item: its changes can't be saved */
function removeFromList(collection: string, edits: Record<string, any>, conflict: EditConflict) {
	walkEdits(collection, edits, {
		alterations(itemCollection, alterations, parentField) {
			if (itemCollection !== conflict.collection || parentField !== conflict.field) return;
			if (!Array.isArray(alterations.update)) return;

			alterations.update = alterations.update.filter((entry: unknown) => !isConflictItem(conflict, entry));
		},
	});
}

/**
 * Apply the choice for a changed field to the item of the page, or to the nested items with conditions that are
 * the item of the conflict
 */
function applyFieldChoice(
	collection: string,
	edits: Record<string, any>,
	rootOnlyIf: OnlyIf,
	conflict: EditConflict,
	choice: ConflictChoice,
	isRoot: boolean
) {
	if (conflict.type !== 'changed') return;

	if (isRoot) {
		applyChoice(edits, rootOnlyIf, conflict, choice);
		return;
	}

	walkEdits(collection, edits, {
		item(itemCollection, item) {
			if (item === edits || itemCollection !== conflict.collection || !isConflictItem(conflict, item)) return;
			if (!item[META_KEY]?.onlyIf) return;

			applyChoice(item, item[META_KEY].onlyIf, conflict, choice);
		},
	});
}

function applyChoice(
	item: Record<string, any>,
	onlyIf: OnlyIf,
	conflict: EditConflict & { type: 'changed' },
	choice: ConflictChoice
) {
	// The save is now based on the current value
	if (choice === 'mine') {
		onlyIf[conflict.field] = { _sha256: sha256Digest(conflict.current) };
		return;
	}

	// Their version is already saved, saving it again would only add an activity and a revision. Keeping their
	// collection or item of a many-to-any reference keeps their whole reference.
	const reference = getReferenceFields(conflict.collection, conflict.field);
	const fields = [conflict.field];

	if (reference) {
		fields.push(conflict.field === reference.collectionField ? reference.itemField : reference.collectionField);
	}

	for (const field of fields) {
		delete item[field];
		delete onlyIf[field];
	}
}

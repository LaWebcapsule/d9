<template>
	<v-drawer
		:model-value="active"
		:title="t('edit_conflicts.title')"
		icon="warning"
		persistent
		@cancel="$emit('cancel')"
	>
		<template #actions>
			<v-button
				v-tooltip.bottom="t('edit_conflicts.resolve')"
				icon
				rounded
				:loading="saving"
				:disabled="!resolvable"
				@click="$emit('resolve', choices)"
			>
				<v-icon name="check" />
			</v-button>
		</template>

		<div class="content">
			<v-notice type="warning">{{ t('edit_conflicts.description') }}</v-notice>

			<div v-for="group in groups" :key="group.id" class="group">
				<div class="group-header">
					<span class="type-label">{{ group.title }}</span>
					<span v-if="group.changedBy" class="changed-by">{{ group.changedBy }}</span>
				</div>

				<template v-if="group.kind === 'item-unavailable'">
					<v-notice type="danger">
						{{ t(group.deleted ? 'edit_conflicts.item_deleted' : 'edit_conflicts.item_unavailable') }}
					</v-notice>
				</template>

				<p v-else-if="group.kind === 'delete-unavailable'">
					{{ t(group.deleted ? 'edit_conflicts.delete_deleted' : 'edit_conflicts.delete_unavailable') }}
				</p>

				<template v-else-if="group.kind === 'delete'">
					<p>{{ t('edit_conflicts.delete_changed') }}</p>

					<div class="choices">
						<v-radio
							block
							value="mine"
							:model-value="choices[group.indexes[0]!]"
							:label="t('edit_conflicts.delete_anyway')"
							@update:model-value="setGroupChoice(group, 'mine')"
						/>
						<v-radio
							block
							value="theirs"
							:model-value="choices[group.indexes[0]!]"
							:label="t('edit_conflicts.keep_item')"
							@update:model-value="setGroupChoice(group, 'theirs')"
						/>
					</div>
				</template>

				<template v-else>
					<div v-for="index in group.indexes" :key="index" class="field">
						<div class="field-name type-label">{{ getFieldName(conflicts[index]!) }}</div>

						<v-notice v-if="manyToOne[index]?.relinked" type="warning" class="relinked">
							{{ manyToOne[index]!.relinked }}
						</v-notice>

						<div class="versions">
							<div class="version" :class="{ selected: choices[index] === 'theirs' }">
								<v-radio
									block
									value="theirs"
									:model-value="choices[index]"
									:label="t('edit_conflicts.keep_theirs')"
									@update:model-value="setChoice(index, 'theirs')"
								/>
								<div v-if="manyToOne[index]" class="related-item">
									<template v-if="manyToOne[index]!.theirs">
										<span class="related-key">#{{ manyToOne[index]!.theirs![manyToOne[index]!.primaryKeyField] }}</span>
										<render-template
											v-if="manyToOne[index]!.template"
											:collection="manyToOne[index]!.collection"
											:template="manyToOne[index]!.template"
											:item="manyToOne[index]!.theirs"
										/>
									</template>
									<value-null v-else />
								</div>
								<revisions-drawer-updates-change v-else deleted :changes="changes[index]!" />
							</div>

							<div class="version" :class="{ selected: choices[index] === 'mine' }">
								<v-radio
									block
									value="mine"
									:model-value="choices[index]"
									:label="t('edit_conflicts.keep_mine')"
									@update:model-value="setChoice(index, 'mine')"
								/>
								<div v-if="manyToOne[index]" class="related-item">
									<template v-if="manyToOne[index]!.mine">
										<span class="related-key">#{{ manyToOne[index]!.mine![manyToOne[index]!.primaryKeyField] }}</span>
										<render-template
											v-if="manyToOne[index]!.template"
											:collection="manyToOne[index]!.collection"
											:template="manyToOne[index]!.template"
											:item="manyToOne[index]!.mine"
										/>
									</template>
									<value-null v-else />
								</div>
								<revisions-drawer-updates-change v-else added :changes="changes[index]!" />
							</div>
						</div>
					</div>
				</template>
			</div>

			<div v-if="droppedItems.length > 0" class="dropped">
				<div class="dropped-header type-title">{{ t('edit_conflicts.not_saved') }}</div>
				<p class="dropped-description">{{ t('edit_conflicts.nested_gone') }}</p>

				<div v-for="item in droppedItems" :key="item.id" class="dropped-item">
					<div class="group-header">
						<span v-if="item.linkingField" class="type-label">{{ item.linkingField }}</span>
						<span v-else class="item-title">
							<span class="type-label">{{ item.title }}</span>
							<render-template
								v-if="item.summary"
								:collection="item.summary.collection"
								:template="item.summary.template"
								:item="item.summary.item"
							/>
						</span>
						<span v-if="item.changedBy" class="changed-by">{{ item.changedBy }}</span>
					</div>

					<!-- Only linked: the link is what won't be saved -->
					<div v-if="item.linkingField" class="dropped-change">
						<v-icon name="remove" small />
						<span class="related-key">#{{ item.key }}</span>
						<render-template
							v-if="item.summary"
							:collection="item.summary.collection"
							:template="item.summary.template"
							:item="item.summary.item"
						/>
					</div>

					<div v-for="change in item.changes" :key="change.field" class="dropped-change">
						<v-icon name="remove" small />
						<span class="field-name">{{ change.name }}</span>
						<span>{{ change.value }}</span>
					</div>
				</div>
			</div>
		</div>
	</v-drawer>
</template>

<script setup lang="ts">
import api from '@/api';
import { useCollectionsStore } from '@/stores/collections';
import { useFieldsStore } from '@/stores/fields';
import { useRelationsStore } from '@/stores/relations';
import {
	ConflictChoice,
	EditConflict,
	META_KEY,
	canReadAllItems,
	getLoadedValuesKey,
	getReferenceFields,
	resolveEditConflicts,
	useLoadedValues,
	walkEdits,
} from '@/utils/edit-conflicts';
import { localizedFormatDistance } from '@/utils/localized-format-distance';
import { userName } from '@/utils/user-name';
import { User } from '@wbce-d9/types';
import { getEndpoint, getFieldsFromTemplate } from '@wbce-d9/utils';
import { diffArrays, diffJson, diffWordsWithSpace } from 'diff';
import { isPlainObject, omit, uniqBy } from 'lodash';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import RevisionsDrawerUpdatesChange, { Change } from './revisions-drawer-updates-change.vue';

interface Props {
	active: boolean;
	collection: string;
	primaryKey: string | number | null;
	edits: Record<string, any>;
	conflicts: EditConflict[];
	saving?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
	saving: false,
});

defineEmits<{
	(e: 'resolve', choices: ConflictChoice[]): void;
	(e: 'cancel'): void;
}>();

const { t } = useI18n();

const collectionsStore = useCollectionsStore();
const fieldsStore = useFieldsStore();
const relationsStore = useRelationsStore();
const loadedValues = useLoadedValues();

type LastChange = { user?: string; timestamp?: string; deleted?: boolean };

const choices = ref<ConflictChoice[]>([]);
const lastChanges = ref<Record<string, LastChange>>({});
const users = ref<Record<string, Partial<User>>>({});

watch(
	() => props.conflicts,
	(conflicts) => {
		// Keeping the local changes is the default, nothing gets lost by accident. The changes to an item someone else
		// removed can't be kept.
		choices.value = conflicts.map((conflict) => (getGoneItem(conflict) ? 'theirs' : 'mine'));
		loadLastChanges(conflicts);
		loadRelatedItems(conflicts);
	},
	{ immediate: true }
);

type Group = {
	id: string;
	/**
	 * `delete`: an item that was deleted was changed, `delete-unavailable`: an item that was deleted is gone already,
	 * `item-unavailable`: the item itself is gone
	 */
	kind: 'changed' | 'delete' | 'delete-unavailable' | 'item-unavailable';
	collection: string;
	key: string | number | null;
	title: string;
	changedBy: string | null;
	/** Whether the item is known to have been deleted, otherwise it may only be hidden from the user */
	deleted: boolean;
	indexes: number[];
};

/** A nested item that was edited, whose changes won't be saved */
type DroppedItem = {
	id: string;
	collection: string;
	key: string | number;
	title: string;
	changedBy: string | null;
	/** The item on one line, as the list or the field that links to it shows it */
	summary: { collection: string; template: string; item: Record<string, any> } | null;
	/** The values I changed. The items nested in it are listed on their own. */
	changes: { field: string; name: string; value: string }[];
	/** For an item I only linked, without changing it: the name of the field I linked it in */
	linkingField: string | null;
};

/**
 * The changes as they will be saved with the current choices: only the conflicts of the items they still contain are
 * left to choose, the other edited items are listed as not saved
 */
const resolvedEdits = computed(
	() =>
		resolveEditConflicts({
			collection: props.collection,
			primaryKey: props.primaryKey,
			edits: props.edits,
			rootOnlyIf: {},
			conflicts: props.conflicts,
			choices: choices.value,
		}).edits
);

/**
 * The nested items of the changes, by id, in the order of the changes. The rows of junction collections are only
 * links: the items they link to are listed instead.
 */
function getNestedItems(edits: Record<string, any>) {
	const items = new Map<string, ItemRef & { key: string | number; edits: Record<string, any> }>();

	walkEdits(props.collection, edits, {
		item(collection, item) {
			const primaryKeyField = fieldsStore.getPrimaryKeyFieldForCollection(collection)?.field;
			const key = primaryKeyField ? item[primaryKeyField] : undefined;
			if (item === edits || key === undefined || key === null || isJunction(collection)) return;

			items.set(getItemId({ collection, key }), { collection, key, edits: item });
		},
	});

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

	const related = getJunctionRelated(item);
	return related ? { collection: related.collection, key: related.key } : item;
}

const savedItems = computed(() => getNestedItems(resolvedEdits.value));

const getCollectionName = (collection: string) => collectionsStore.getCollection(collection)?.name ?? collection;

function getItemTitle(item: ItemRef) {
	return `${getCollectionName(item.collection)} #${item.key}`;
}

const droppedItems = computed<DroppedItem[]>(() =>
	[...getNestedItems(props.edits).entries()]
		.filter(([id]) => !savedItems.value.has(id))
		.flatMap(([id, { edits, ...item }]) => {
			const changes = getFieldChanges(item.collection, edits);
			const hasNested = hasNestedEdits(item.collection, edits);

			// Nothing of its own is lost: the items in it are listed
			if (changes.length === 0 && hasNested) return [];

			const isGoneBy = (conflict: EditConflict) => {
				const gone = getGoneItem(conflict);
				return !!gone && getItemId(getListedItem(gone)) === id;
			};

			// Who changed it: its own conflict, or the one that made it gone, like removing its link from a list
			const conflict: ItemRef =
				props.conflicts.find((conflict) => getItemId(conflict) === id) ?? props.conflicts.find(isGoneBy) ?? item;

			return {
				id,
				...item,
				title: getItemTitle(item),
				changedBy: getChangedBy(conflict, isJunction(conflict.collection)),
				summary: getListSummary(item),
				changes,
				linkingField: changes.length === 0 ? getLinkingFieldName(item) : null,
			};
		})
);

function hasNestedEdits(collection: string, edits: Record<string, any>) {
	let hasEdits = false;

	walkEdits(collection, edits, {
		item(_collection, item) {
			if (item !== edits) hasEdits = true;
		},
		alterations(_collection, alterations) {
			if (['create', 'update', 'delete'].some((key) => alterations[key]?.length > 0)) hasEdits = true;
		},
	});

	return hasEdits;
}

/**
 * The name of the field the item is linked in: the many-to-one field, or the list, also for an item linked through a
 * junction row
 */
function getLinkingFieldName(target: ItemRef) {
	const collections = new Map<Record<string, any>, string>();
	const lists = new Map<Record<string, any>, { collection: string; field: string }>();
	let linking: { collection: string; field: string } | null = null;

	const isTarget = (collection: string, item: Record<string, any>) => {
		const primaryKeyField = fieldsStore.getPrimaryKeyFieldForCollection(collection)?.field;
		return (
			collection === target.collection && !!primaryKeyField && String(item[primaryKeyField]) === String(target.key)
		);
	};

	walkEdits(props.collection, props.edits, {
		alterations(collection, alterations, parentField) {
			const relation = relationsStore.relations.find(
				(relation) => relation.collection === collection && relation.field === parentField
			);

			if (!relation?.related_collection || !relation.meta?.one_field) return;

			for (const entry of [...(alterations.create ?? []), ...(alterations.update ?? [])]) {
				if (isPlainObject(entry))
					lists.set(entry, { collection: relation.related_collection, field: relation.meta.one_field });
			}
		},
		item(collection, item, parent) {
			collections.set(item, collection);
			if (!isTarget(collection, item)) return;

			const list = lists.get(item);

			if (list) {
				linking = list;
			} else if (parent) {
				const parentCollection = collections.get(parent.item);
				if (!parentCollection) return;

				const relation = relationsStore.getRelationForField(parentCollection, parent.field);

				// Linked through a row of a junction collection: the list of the row
				linking = relation?.meta?.junction_field
					? lists.get(parent.item) ?? null
					: { collection: parentCollection, field: parent.field };
			}
		},
	});

	const field = linking as { collection: string; field: string } | null;
	if (!field) return null;

	return fieldsStore.getField(field.collection, field.field)?.name ?? field.field;
}

function getFieldChanges(collection: string, edits: Record<string, any>) {
	const primaryKeyField = fieldsStore.getPrimaryKeyFieldForCollection(collection)?.field;

	return Object.entries(edits).flatMap(([field, value]) => {
		if (field === primaryKeyField || field.startsWith('$')) return [];

		// A list, or an item that is listed on its own
		if (Array.isArray(value) || (isPlainObject(value) && getRelatedKey(collection, field, value) === null)) return [];
		if (isPlainObject(value) && hasOwnEdits(collection, field, value)) return [];

		const name = fieldsStore.getField(collection, field)?.name ?? field;
		const key = isPlainObject(value) ? getRelatedKey(collection, field, value) : null;

		return [{ field, name, value: key !== null ? `#${key}` : formatValue(value) }];
	});
}

/** Whether a many-to-one value changes the item it links to, which is then listed on its own */
function hasOwnEdits(collection: string, field: string, value: Record<string, any>) {
	const primaryKeyField = getManyToOneField({ collection, field })?.primaryKeyField;
	return Object.keys(value).some((key) => key !== primaryKeyField && !key.startsWith('$'));
}

/** The key of the item a many-to-one value links to */
function getRelatedKey(collection: string, field: string, value: Record<string, any>) {
	const manyToOne = getManyToOneField({ collection, field });
	return manyToOne ? value[manyToOne.primaryKeyField] ?? null : null;
}

const groups = computed<Group[]>(() => {
	const groups: Record<string, Group> = {};

	props.conflicts.forEach((conflict, index) => {
		if (isLinkToGoneItem(conflict) || isLinkToSameItem(conflict)) return;

		const isRoot = isRootItem(conflict);

		if (conflict.action === 'update' && !isRoot) {
			// Listed with the items that won't be saved
			if (getGoneItem(conflict) || !savedItems.value.has(getItemId(getListedItem(conflict)))) return;
		} else if (getGoneItem(conflict)) {
			return;
		}

		const id = `${conflict.collection}:${conflict.key}:${conflict.action}:${conflict.type}`;

		if (!groups[id]) {
			let kind: Group['kind'] = 'changed';

			if (conflict.action === 'delete') kind = conflict.type === 'unavailable' ? 'delete-unavailable' : 'delete';
			else if (conflict.type === 'unavailable') kind = 'item-unavailable';

			groups[id] = {
				id,
				kind,
				collection: conflict.collection,
				key: conflict.key,
				title: isRoot ? getCollectionName(conflict.collection) : getItemTitle(getListedItem(conflict)),
				changedBy: getChangedBy(conflict, isJunction(conflict.collection)),
				deleted: !!lastChanges.value[getItemId(conflict)]?.deleted,
				indexes: [],
			};
		}

		groups[id]!.indexes.push(index);
	});

	return Object.values(groups);
});

type ItemRef = { collection: string; key: string | number | null };

/**
 * The nested item whose changes can't be saved anymore because of the conflict: it was deleted, removed from the list
 * of this item, or unlinked from the many-to-one field it was edited in, or it's hidden from the user now
 */
function getGoneItem(conflict: EditConflict): ItemRef | null {
	if (conflict.action !== 'update') return null;
	if (isUnlinkedManyToOne(conflict)) return getUnlinkedManyToOneItem(conflict);
	if (isRootItem(conflict)) return null;

	return conflict.type === 'unavailable' || isListLinkConflict(conflict)
		? { collection: conflict.collection, key: conflict.key }
		: null;
}

/**
 * Someone else changed a many-to-one field whose related item was edited here, without changing the field itself:
 * the item isn't linked anymore
 */
function isUnlinkedManyToOne(conflict: EditConflict) {
	if (conflict.type !== 'changed' || conflict.key === null) return false;

	const field = getManyToOneField(conflict);
	const mine = getMyValue(conflict);
	if (!field || !isPlainObject(mine)) return false;

	const loaded = loadedValues?.get(getLoadedValuesKey(conflict.collection, conflict.key))?.[conflict.field!];
	if (loaded === undefined) return false;

	const loadedKey = getRelatedVersion(loaded, field.primaryKeyField).key;
	const myKey = getRelatedVersion(mine, field.primaryKeyField).key;

	return loadedKey !== null && myKey !== null && String(loadedKey) === String(myKey);
}

function getUnlinkedManyToOneItem(conflict: EditConflict): ItemRef | null {
	const field = getManyToOneField(conflict);
	if (!field) return null;

	return { collection: field.collection, key: getRelatedVersion(getMyValue(conflict), field.primaryKeyField).key };
}

const resolvable = computed(() => groups.value.every((group) => group.kind !== 'item-unavailable'));

function isRootItem(conflict: EditConflict) {
	if (conflict.collection !== props.collection) return false;

	// A singleton that is gone
	if (conflict.key === null) return true;

	return String(conflict.key) === String(props.primaryKey);
}

/**
 * The field that links an item edited in a list of this item to this item changed: someone else removed it
 * from the list, or moved it to another item
 */
function isListLinkConflict(conflict: EditConflict) {
	if (conflict.type !== 'changed' || !conflict.field || isRootItem(conflict)) return false;

	const primaryKeyField = fieldsStore.getPrimaryKeyFieldForCollection(conflict.collection)?.field;
	if (!primaryKeyField) return false;

	let isListLink = false;

	walkEdits(props.collection, props.edits, {
		alterations(collection, alterations, parentField) {
			if (collection !== conflict.collection || parentField !== conflict.field) return;

			// Only the lists of this item
			if (!Object.values(props.edits).includes(alterations)) return;

			const isEdited = (alterations['update'] ?? []).some(
				(item: Record<string, any>) => String(item[primaryKeyField]) === String(conflict.key)
			);

			if (isEdited) isListLink = true;
		},
	});

	return isListLink;
}

/**
 * The item as the list of this item or the field that links to it shows it, on one line, with the values the item
 * drawer loaded
 */
function getListSummary(conflict: ItemRef): Group['summary'] {
	if (conflict.key === null) return null;

	const item = loadedValues?.get(getLoadedValuesKey(conflict.collection, conflict.key));

	// The list of this item the item is in
	const relation = relationsStore.relations.find(
		(relation) =>
			relation.collection === conflict.collection &&
			relation.related_collection === props.collection &&
			!!relation.meta?.one_field
	);

	const listField =
		relation?.related_collection && relation.meta?.one_field
			? fieldsStore.getField(relation.related_collection, relation.meta.one_field)
			: null;

	if (!item) return null;

	const listTemplate = listField?.meta?.options?.template ?? listField?.meta?.display_options?.template;
	if (listTemplate) return { collection: conflict.collection, template: listTemplate, item };

	// A many-to-one item: as the field that links to it shows it
	const manyToOneTemplate = getLinkingManyToOneField(conflict)?.template;
	if (manyToOneTemplate) return { collection: conflict.collection, template: manyToOneTemplate, item };

	const template = collectionsStore.getCollection(conflict.collection)?.meta?.display_template;
	return template ? { collection: conflict.collection, template, item } : null;
}

/**
 * The many-to-one field the changes link the conflict item with
 */
function getLinkingManyToOneField(conflict: ItemRef) {
	const primaryKeyField = fieldsStore.getPrimaryKeyFieldForCollection(conflict.collection)?.field;
	if (!primaryKeyField) return null;

	const collections = new Map<Record<string, any>, string>();
	let linkingField: ManyToOneField | null = null;

	walkEdits(props.collection, props.edits, {
		item(collection, item, parent) {
			collections.set(item, collection);

			if (!parent || collection !== conflict.collection) return;
			if (String(item[primaryKeyField]) !== String(conflict.key)) return;

			// The parent is visited before the items it contains
			const parentCollection = collections.get(parent.item);

			if (parentCollection) {
				linkingField = getManyToOneField({ collection: parentCollection, field: parent.field });
			}
		},
	});

	return linkingField as ManyToOneField | null;
}

/**
 * For a row of a junction collection of a list of this item: the item it links to, as the changes or the item
 * drawer have it
 */
function getJunctionRelated(conflict: ItemRef) {
	if (conflict.key === null) return null;

	const toParent = relationsStore.relations.find(
		(relation) =>
			relation.collection === conflict.collection &&
			relation.related_collection === props.collection &&
			!!relation.meta?.one_field &&
			!!relation.meta?.junction_field
	);

	const junctionField = toParent?.meta?.junction_field;
	if (!junctionField) return null;

	const loaded = loadedValues?.get(getLoadedValuesKey(conflict.collection, conflict.key)) ?? {};
	const row = { ...loaded, ...findInEdits(conflict) };

	const toRelated = relationsStore.relations.find(
		(relation) => relation.collection === conflict.collection && relation.field === junctionField
	);

	const collectionField = toRelated?.meta?.one_collection_field;
	const collection: string | null = toRelated?.related_collection ?? (collectionField ? row[collectionField] : null);

	const primaryKeyField = collection ? fieldsStore.getPrimaryKeyFieldForCollection(collection)?.field : null;
	if (!collection || !primaryKeyField) return null;

	const value = row[junctionField];
	const key = isPlainObject(value) ? value[primaryKeyField] : value;
	if (key === undefined || key === null) return null;

	return { collection, key };
}

/** The changes to a nested item */
function findInEdits(target: ItemRef) {
	const primaryKeyField = fieldsStore.getPrimaryKeyFieldForCollection(target.collection)?.field;
	let found: Record<string, any> | null = null;

	walkEdits(props.collection, props.edits, {
		item(collection, item) {
			if (collection === target.collection && primaryKeyField && String(item[primaryKeyField]) === String(target.key))
				found = item;
		},
	});

	return found as Record<string, any> | null;
}

/**
 * A link that someone else's change only cleared because the linked item is gone, which is shown on its own
 */
function isLinkToGoneItem(conflict: EditConflict) {
	if (conflict.type !== 'changed' || (conflict.current !== null && conflict.current !== undefined)) return false;

	const field = getManyToOneField(conflict);
	if (!field) return false;

	const mine = getRelatedVersion(getMyValue(conflict), field.primaryKeyField);

	return (
		mine.key !== null &&
		props.conflicts.some(
			(other) =>
				other.type === 'unavailable' && other.collection === field.collection && String(other.key) === String(mine.key)
		)
	);
}

/**
 * Someone else linked the same item: there's nothing to choose, the changes to the item are kept
 */
function isLinkToSameItem(conflict: EditConflict) {
	const field = getManyToOneField(conflict);
	if (!field || conflict.type !== 'changed') return false;

	const theirs = getRelatedVersion(conflict.current, field.primaryKeyField).key;
	const mine = getRelatedVersion(getMyValue(conflict), field.primaryKeyField).key;

	return theirs !== null && mine !== null && String(theirs) === String(mine);
}

function setGroupChoice(group: Group, choice: ConflictChoice) {
	for (const index of group.indexes) choices.value[index] = choice;
}

/**
 * The collection and the item of a many-to-any reference are chosen together
 */
function setChoice(index: number, choice: ConflictChoice) {
	const conflict = props.conflicts[index]!;
	const reference = conflict.field ? getReferenceFields(conflict.collection, conflict.field) : null;

	props.conflicts.forEach((other, otherIndex) => {
		const isPartOfReference =
			reference &&
			other.collection === conflict.collection &&
			String(other.key) === String(conflict.key) &&
			(other.field === reference.collectionField || other.field === reference.itemField);

		if (otherIndex === index || isPartOfReference) choices.value[otherIndex] = choice;
	});
}

function getFieldName(conflict: EditConflict) {
	if (!conflict.field) return '';
	return fieldsStore.getField(conflict.collection, conflict.field)?.name ?? conflict.field;
}

function getMyValue(conflict: EditConflict) {
	if (!conflict.field) return undefined;
	if (isRootItem(conflict)) return props.edits[conflict.field];

	const primaryKeyField = fieldsStore.getPrimaryKeyFieldForCollection(conflict.collection)?.field;
	let value: unknown;

	walkEdits(props.collection, props.edits, {
		alterations(collection, alterations, parentField) {
			if (collection !== conflict.collection || conflict.field !== parentField || !primaryKeyField) return;

			// Only known for the lists of this item
			if (!Object.values(props.edits).includes(alterations)) return;

			// The changes keep the item linked to this item
			const isEdited = (alterations['update'] ?? []).some(
				(item: Record<string, any>) => String(item[primaryKeyField]) === String(conflict.key)
			);

			if (isEdited) value = props.primaryKey;
		},
		item(collection, item) {
			if (collection !== conflict.collection || !primaryKeyField) return;
			if (String(item[primaryKeyField]) === String(conflict.key) && conflict.field! in item)
				value = item[conflict.field!];
		},
	});

	return value;
}

function getChangedBy(conflict: ItemRef, isLink = false) {
	const lastChange = lastChanges.value[getItemId(conflict)];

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

function getItemId(conflict: ItemRef) {
	return `${conflict.collection}:${conflict.key}`;
}

/**
 * Who changed the conflicting items last and when, as far as the user is allowed to know
 */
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
	try {
		const response = await api.get('/activity', {
			params: {
				filter: {
					collection: { _eq: conflict.collection },
					item: { _eq: String(conflict.key) },
					action: { _eq: 'delete' },
				},
				sort: ['-id'],
				fields: ['user', 'timestamp'],
				limit: 1,
			},
		});

		const activity = response.data.data[0];
		if (!activity) return {};

		return {
			deleted: true,
			...(activity.user ? { user: String(activity.user) } : {}),
			...(activity.timestamp ? { timestamp: activity.timestamp } : {}),
		};
	} catch {
		return {};
	}
}

async function getLastChangeFromActivity(conflict: EditConflict): Promise<LastChange> {
	// The latest activity the user can see is only the latest one when nothing is hidden from them
	if (!canReadAllItems('directus_activity')) return {};

	try {
		const response = await api.get('/activity', {
			params: {
				filter: {
					collection: { _eq: conflict.collection },
					item: { _eq: String(conflict.key) },
					action: { _in: ['create', 'update', 'delete'] },
				},
				sort: ['-id'],
				fields: ['user', 'timestamp'],
				limit: 1,
			},
		});

		const activity = response.data.data[0];

		return {
			...(activity?.user ? { user: String(activity.user) } : {}),
			...(activity?.timestamp ? { timestamp: activity.timestamp } : {}),
		};
	} catch {
		return {};
	}
}

/** `template` is `null` when the field has none, the key is always shown */
type ManyToOneField = { collection: string; primaryKeyField: string; template: string | null };

/**
 * A many-to-one field is shown as the related item, through the template the field shows it with
 */
function getManyToOneField(conflict: { collection: string; field?: string | null }): ManyToOneField | null {
	if (!conflict.field) return null;

	const relation = relationsStore.getRelationForField(conflict.collection, conflict.field);

	if (
		!relation?.related_collection ||
		relation.collection !== conflict.collection ||
		relation.field !== conflict.field
	) {
		return null;
	}

	const primaryKeyField = fieldsStore.getPrimaryKeyFieldForCollection(relation.related_collection)?.field;
	if (!primaryKeyField) return null;

	const field = fieldsStore.getField(conflict.collection, conflict.field);

	const template =
		field?.meta?.display_options?.template ??
		field?.meta?.options?.template ??
		collectionsStore.getCollection(relation.related_collection)?.meta?.display_template ??
		null;

	return { collection: relation.related_collection, primaryKeyField, template };
}

/**
 * The key of a many-to-one value, and the changes made to the related item, without the conditions
 */
function getRelatedVersion(value: unknown, primaryKeyField: string) {
	if (isPlainObject(value)) {
		const item = value as Record<string, any>;
		return { key: item[primaryKeyField] ?? null, edits: omit(item, META_KEY) };
	}

	return { key: (value as string | number | null | undefined) ?? null, edits: {} };
}

// The related items of many-to-one fields with conflicts, as far as the user is allowed to read them
const relatedItems = ref<Record<string, Record<string, any>>>({});

async function loadRelatedItems(conflicts: EditConflict[]) {
	const keysByCollection = new Map<string, { field: ManyToOneField; keys: Set<string | number> }>();

	for (const conflict of conflicts) {
		const field = getManyToOneField(conflict);
		if (!field) continue;

		const entry = keysByCollection.get(field.collection) ?? { field, keys: new Set() };

		for (const value of [conflict.current, getMyValue(conflict)]) {
			const { key } = getRelatedVersion(value, field.primaryKeyField);
			if (key !== null) entry.keys.add(key);
		}

		keysByCollection.set(field.collection, entry);
	}

	await Promise.all(
		[...keysByCollection.entries()].map(async ([collection, { field, keys }]) => {
			// Without a template only the key is shown
			if (keys.size === 0 || !field.template) return;

			try {
				const response = await api.get(getEndpoint(collection), {
					params: {
						filter: { [field.primaryKeyField]: { _in: [...keys] } },
						fields: [field.primaryKeyField, ...getFieldsFromTemplate(field.template)],
						limit: -1,
					},
				});

				for (const item of response.data.data) {
					relatedItems.value[`${collection}:${item[field.primaryKeyField]}`] = item;
				}
			} catch {
				// Without permission to read them, the related items are shown with their key
			}
		})
	);
}

const manyToOne = computed(() =>
	props.conflicts.map((conflict) => {
		const field = getManyToOneField(conflict);
		if (!field) return null;

		const toItem = (value: unknown) => {
			const { key, edits } = getRelatedVersion(value, field.primaryKeyField);
			if (key === null && Object.keys(edits).length === 0) return null;

			const loaded = key === null ? {} : relatedItems.value[`${field.collection}:${key}`] ?? {};
			return { [field.primaryKeyField]: key, ...loaded, ...edits };
		};

		const theirs = getRelatedVersion(conflict.current, field.primaryKeyField);
		const mine = getRelatedVersion(getMyValue(conflict), field.primaryKeyField);

		// Their version points to another item. Keeping it also drops my changes to mine, which are then listed with
		// the changes that won't be saved.
		const relinked =
			theirs.key !== null && (mine.key === null || String(theirs.key) !== String(mine.key))
				? t('edit_conflicts.relinked')
				: null;

		return {
			...field,
			theirs: toItem(conflict.current),
			mine: toItem(getMyValue(conflict)),
			relinked,
		};
	})
);

// Their version compared to mine, in the same way revisions show what an update changed
const changes = computed(() =>
	props.conflicts.map((conflict) => getChanges(conflict.current, getMyValue(conflict)) as Change[])
);

function getChanges(theirs: unknown, mine: unknown) {
	if (typeof theirs === 'string' && typeof mine === 'string' && mine.length > 25) {
		return diffWordsWithSpace(theirs, mine);
	}

	if (Array.isArray(theirs) && Array.isArray(mine)) {
		return diffArrays(theirs, mine);
	}

	if (theirs && mine && typeof theirs === 'object' && typeof mine === 'object') {
		return diffJson(theirs, mine);
	}

	// This is considering the whole thing a change
	return [
		{ removed: true, value: formatValue(theirs) },
		{ added: true, value: formatValue(mine) },
	];
}

function formatValue(value: unknown) {
	if (value === null || value === undefined) return '';
	if (typeof value === 'string') return value;
	return JSON.stringify(value, null, 2);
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
</script>

<style lang="scss" scoped>
.content {
	padding: var(--content-padding);
	padding-top: 0;
	padding-bottom: var(--content-padding-bottom);
}

.group {
	margin-top: 32px;
}

.group-header {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: 12px;
	margin-bottom: 12px;
	padding-bottom: 8px;
	border-bottom: var(--border-width) solid var(--border-subdued);
}

.dropped {
	margin-top: 48px;
}

.dropped-header {
	margin-bottom: 8px;
}

.dropped-description {
	margin-bottom: 20px;
	color: var(--foreground-subdued);
}

.dropped-item + .dropped-item {
	margin-top: 20px;
}

.item-title {
	display: flex;
	gap: 8px;
	align-items: baseline;

	.render-template {
		height: auto;
	}

	:deep(.vertical-aligner) {
		display: none;
	}
}

.dropped-change {
	display: flex;
	gap: 12px;
	align-items: center;
	padding: 8px 12px;
	color: var(--danger);
	background-color: var(--danger-alt);
	border-radius: var(--border-radius);

	& + & {
		margin-top: 4px;
	}

	.field-name {
		min-width: 120px;
		font-weight: 600;
	}
}

.changed-by {
	color: var(--foreground-subdued);
}

.choices {
	display: grid;
	gap: 8px;
	margin-top: 12px;
}

.field + .field {
	margin-top: 20px;
}

.field-name {
	margin-bottom: 8px;
}

.versions {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
	gap: 12px;
}

.version {
	display: flex;
	flex-direction: column;
	gap: 8px;
	padding: 8px;
	border: var(--border-width) solid var(--border-subdued);
	border-radius: var(--border-radius);

	&.selected {
		border-color: var(--primary);
	}
}

.related-item {
	display: flex;
	gap: 8px;
	align-items: baseline;
	padding: 8px 12px;
	border-radius: var(--border-radius);
	background-color: var(--background-subdued);
}

.relinked {
	margin-bottom: 12px;
}

.related-key {
	color: var(--foreground-subdued);
	font-family: var(--family-monospace);
}

.versions .version .change-line {
	max-height: 240px;
	overflow: auto;
	white-space: pre-wrap;
	word-break: break-word;
	border-radius: var(--border-radius);
}
</style>

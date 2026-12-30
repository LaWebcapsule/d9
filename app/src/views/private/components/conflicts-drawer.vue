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
				@click="$emit('resolve', new Map(choices))"
			>
				<v-icon name="check" />
			</v-button>
		</template>

		<div class="content">
			<v-notice type="warning">
				{{ t(shown.groups.length > 0 ? 'edit_conflicts.description' : 'edit_conflicts.nothing_to_choose') }}
			</v-notice>

			<div v-for="group in shown.groups" :key="group.id" class="group">
				<div class="group-header">
					<span class="type-label">{{ group.title }}</span>
					<span v-if="getChangedBy(group.author)" class="changed-by">{{ getChangedBy(group.author) }}</span>
				</div>

				<template v-if="group.kind === 'item-unavailable'">
					<v-notice type="danger">
						{{ t(isDeleted(group.item) ? 'edit_conflicts.item_deleted' : 'edit_conflicts.item_unavailable') }}
					</v-notice>
				</template>

				<p v-else-if="group.kind === 'delete-unavailable'">
					{{ t(isDeleted(group.item) ? 'edit_conflicts.delete_deleted' : 'edit_conflicts.delete_unavailable') }}
				</p>

				<template v-else-if="group.kind === 'delete'">
					<p>{{ t('edit_conflicts.delete_changed') }}</p>
					<div class="choices">
						<v-radio
							block
							value="mine"
							:model-value="choices.get(group.conflicts[0]!)"
							:label="t('edit_conflicts.delete_anyway')"
							@update:model-value="setGroupChoice(group, 'mine')"
						/>
						<v-radio
							block
							value="theirs"
							:model-value="choices.get(group.conflicts[0]!)"
							:label="t('edit_conflicts.keep_item')"
							@update:model-value="setGroupChoice(group, 'theirs')"
						/>
					</div>
				</template>

				<template v-else>
					<template v-for="conflict in group.conflicts" :key="conflict.field">
						<conflict-field
							v-if="conflict.type === 'changed'"
							:conflict="conflict"
							:my-value="presentation.getMyValue(conflict)"
							:choice="getChoice(choices, conflict)"
							:related-items="relatedItems"
							@update:choice="setChoice(conflict, $event)"
						/>
					</template>
				</template>
			</div>

			<div v-if="shown.droppedItems.length > 0" class="dropped">
				<div class="dropped-header type-title">{{ t('edit_conflicts.not_saved') }}</div>
				<p class="dropped-description">{{ t('edit_conflicts.nested_gone') }}</p>

				<div v-for="item in shown.droppedItems" :key="item.id" class="dropped-item">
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
						<span v-if="getChangedBy(item.author)" class="changed-by">{{ getChangedBy(item.author) }}</span>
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
import {
	ConflictChoice,
	ConflictChoices,
	EditConflict,
	getChoice,
	getReferenceFields,
	isSameKey,
	useLoadedValues,
} from '@/utils/edit-conflicts';
import { computed, ref, toRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import ConflictField from './conflict-field.vue';
import { ConflictGroup, createConflictPresentation } from './conflict-presentation';
import { useConflictAuthors } from './use-conflict-authors';
import { useConflictRelatedItems } from './use-conflict-related-items';

interface Props {
	active: boolean;
	collection: string;
	/** `null` for a new item, or a singleton that doesn't exist yet */
	primaryKey: string | number | null;
	edits: Record<string, any>;
	conflicts: EditConflict[];
	saving?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
	saving: false,
});

defineEmits<{
	(e: 'resolve', choices: ConflictChoices): void;
	(e: 'cancel'): void;
}>();

const { t } = useI18n();
const loadedValues = useLoadedValues();

const presentation = computed(() =>
	createConflictPresentation({
		collection: props.collection,
		primaryKey: props.primaryKey,
		edits: props.edits,
		conflicts: props.conflicts,
		loadedValues,
	})
);

const choices = ref<ConflictChoices>(new Map());

watch(
	() => props.conflicts,
	() => {
		choices.value = presentation.value.getDefaultChoices();
	},
	{ immediate: true }
);

/** The conflicts left to choose for, and the changes that won't be saved with the current choices */
const shown = computed(() => presentation.value.present(choices.value));

const resolvable = computed(() => shown.value.groups.every((group) => group.kind !== 'item-unavailable'));

const conflicts = toRef(props, 'conflicts');
const { getChangedBy, isDeleted } = useConflictAuthors(conflicts);
const { relatedItems } = useConflictRelatedItems(conflicts, (conflict) => presentation.value.getMyValue(conflict));

function setGroupChoice(group: ConflictGroup, choice: ConflictChoice) {
	for (const conflict of group.conflicts) choices.value.set(conflict, choice);
}

/**
 * The collection and the item of a many-to-any reference are chosen together
 */
function setChoice(conflict: EditConflict, choice: ConflictChoice) {
	const reference = conflict.field ? getReferenceFields(conflict.collection, conflict.field) : null;

	for (const other of props.conflicts) {
		const isPartOfReference =
			reference &&
			other.collection === conflict.collection &&
			isSameKey(other.key, conflict.key) &&
			(other.field === reference.collectionField || other.field === reference.itemField);

		if (other === conflict || isPartOfReference) choices.value.set(other, choice);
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

.related-key {
	color: var(--foreground-subdued);
	font-family: var(--family-monospace);
}
</style>

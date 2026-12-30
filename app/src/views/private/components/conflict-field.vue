<template>
	<div class="conflict-field">
		<div class="field-name type-label">{{ fieldName }}</div>
		<v-notice v-if="relinked" type="warning" class="relinked">{{ t('edit_conflicts.relinked') }}</v-notice>
		<div class="versions">
			<div
				v-for="version in VERSIONS"
				:key="version.choice"
				class="version"
				:class="{ selected: choice === version.choice }"
			>
				<v-radio
					block
					:value="version.choice"
					:model-value="choice"
					:label="t(version.label)"
					@update:model-value="$emit('update:choice', version.choice)"
				/>
				<div v-if="manyToOne" class="related-item">
					<template v-if="manyToOne[version.choice]">
						<span class="related-key">#{{ manyToOne[version.choice]![manyToOne.primaryKeyField] }}</span>
						<render-template
							v-if="manyToOne.template"
							:collection="manyToOne.collection"
							:template="manyToOne.template"
							:item="manyToOne[version.choice]"
						/>
					</template>
					<value-null v-else />
				</div>
				<revisions-drawer-updates-change
					v-else
					:added="version.choice === 'mine'"
					:deleted="version.choice === 'theirs'"
					:changes="changes"
				/>
			</div>
		</div>
	</div>
</template>

<script setup lang="ts">
import { useFieldsStore } from '@/stores/fields';
import { ConflictChoice, EditConflict, getItemId, getRelatedVersion, isSameKey } from '@/utils/edit-conflicts';
import { diffArrays, diffJson, diffWordsWithSpace } from 'diff';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { formatValue, getManyToOneDisplay } from './conflict-presentation';
import RevisionsDrawerUpdatesChange, { Change } from './revisions-drawer-updates-change.vue';

interface Props {
	conflict: EditConflict & { type: 'changed' };
	/** The value of the field in the edits */
	myValue: unknown;
	choice: ConflictChoice;
	/** The related items of many-to-one fields, by item id */
	relatedItems: Record<string, Record<string, any>>;
}

const props = defineProps<Props>();

defineEmits<{
	(e: 'update:choice', choice: ConflictChoice): void;
}>();

const { t } = useI18n();
const fieldsStore = useFieldsStore();

const VERSIONS = [
	{ choice: 'theirs', label: 'edit_conflicts.keep_theirs' },
	{ choice: 'mine', label: 'edit_conflicts.keep_mine' },
] as const;

const fieldName = computed(
	() => fieldsStore.getField(props.conflict.collection, props.conflict.field)?.name ?? props.conflict.field
);

/** Both versions of a many-to-one field, as the related items */
const manyToOne = computed(() => {
	const display = getManyToOneDisplay(props.conflict);
	if (!display) return null;

	const toItem = (value: unknown) => {
		const { key, edits } = getRelatedVersion(value, display.primaryKeyField);
		if (key === null && Object.keys(edits).length === 0) return null;

		const loaded = key === null ? {} : props.relatedItems[getItemId({ collection: display.collection, key })] ?? {};
		return { [display.primaryKeyField]: key, ...loaded, ...edits };
	};

	return { ...display, theirs: toItem(props.conflict.current), mine: toItem(props.myValue) };
});

/**
 * Their version points to another item. Keeping it also drops my changes to mine, which are then listed with the
 * changes that won't be saved.
 */
const relinked = computed(() => {
	const display = getManyToOneDisplay(props.conflict);
	if (!display) return false;

	const theirs = getRelatedVersion(props.conflict.current, display.primaryKeyField).key;
	const mine = getRelatedVersion(props.myValue, display.primaryKeyField).key;

	return theirs !== null && (mine === null || !isSameKey(theirs, mine));
});

// Their version compared to mine, in the same way revisions show what an update changed
const changes = computed(() => getChanges(props.conflict.current, props.myValue) as Change[]);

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
</script>

<style lang="scss" scoped>
.conflict-field + .conflict-field {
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

	:deep(.change-line) {
		max-height: 240px;
		overflow: auto;
		white-space: pre-wrap;
		word-break: break-word;
		border-radius: var(--border-radius);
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
</style>

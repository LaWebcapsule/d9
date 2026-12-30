import api from '@/api';
import { EditConflict, getItemId, getRelatedVersion } from '@/utils/edit-conflicts';
import { getEndpoint, getFieldsFromTemplate } from '@wbce-d9/utils';
import { Ref, ref, watch } from 'vue';
import { ManyToOneDisplay, getManyToOneDisplay } from './conflict-presentation';

/**
 * The related items of the many-to-one fields with conflicts, both versions, as far as the user is allowed to read
 * them. By item id.
 */
export function useConflictRelatedItems(
	conflicts: Ref<EditConflict[]>,
	getMyValue: (conflict: EditConflict) => unknown
) {
	const relatedItems = ref<Record<string, Record<string, any>>>({});

	watch(conflicts, loadRelatedItems, { immediate: true });

	return { relatedItems };

	async function loadRelatedItems(conflicts: EditConflict[]) {
		const keysByCollection = new Map<string, { display: ManyToOneDisplay; keys: Set<string | number> }>();

		for (const conflict of conflicts) {
			const display = getManyToOneDisplay(conflict);
			if (!display) continue;

			const entry = keysByCollection.get(display.collection) ?? { display, keys: new Set() };

			for (const value of [conflict.current, getMyValue(conflict)]) {
				const { key } = getRelatedVersion(value, display.primaryKeyField);
				if (key !== null) entry.keys.add(key);
			}

			keysByCollection.set(display.collection, entry);
		}

		await Promise.all(
			[...keysByCollection.entries()].map(async ([collection, { display, keys }]) => {
				// Without a template only the key is shown
				if (keys.size === 0 || !display.template) return;

				try {
					const response = await api.get(getEndpoint(collection), {
						params: {
							filter: { [display.primaryKeyField]: { _in: [...keys] } },
							fields: [display.primaryKeyField, ...getFieldsFromTemplate(display.template)],
							limit: -1,
						},
					});

					for (const item of response.data.data) {
						relatedItems.value[getItemId({ collection, key: item[display.primaryKeyField] })] = item;
					}
				} catch {
					// Without permission to read them, the related items are shown with their key
				}
			})
		);
	}
}

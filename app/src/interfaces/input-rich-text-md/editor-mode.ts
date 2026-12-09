import { computed, type WritableComputedRef } from 'vue';
import { useLocalStorage } from '@/composables/use-local-storage';

export type EditorModeOption = 'rich-and-markdown' | 'rich-only' | 'markdown-only';
export type EditorMode = 'rich' | 'markdown';

/** Key passed to `useLocalStorage`, which prefixes it with `directus-`. */
export const MODE_STORAGE_KEY = 'markdown-editor-mode';

/**
 * The mode the user last switched to, remembered across fields and sessions. Anything else stored
 * under the key reads as no preference.
 */
export function useStoredMode(): WritableComputedRef<EditorMode | undefined> {
	const { data } = useLocalStorage(MODE_STORAGE_KEY);

	return computed({
		get: () => (data.value === 'rich' || data.value === 'markdown' ? data.value : undefined),
		set: (mode) => {
			data.value = mode ?? null;
		},
	});
}

/**
 * Mode the editor opens in. `isRepresentable` is only called when the result depends on it, as the
 * check parses and renders the whole value.
 */
export function resolveInitialMode(args: {
	option: EditorModeOption;
	stored?: EditorMode;
	isRepresentable: () => boolean;
}): { mode: EditorMode; fellBack: boolean } {
	const { option, stored, isRepresentable } = args;

	if (option === 'markdown-only') return { mode: 'markdown', fellBack: false };

	// rich-and-markdown: honour the stored preference, default to rich when the content allows it.
	if (option === 'rich-and-markdown' && stored === 'markdown') return { mode: 'markdown', fellBack: false };

	return isRepresentable() ? { mode: 'rich', fellBack: false } : { mode: 'markdown', fellBack: true };
}

export function canSwitchTo(target: EditorMode, args: { option: EditorModeOption; representable: boolean }): boolean {
	const { option, representable } = args;

	if (target === 'rich') return option !== 'markdown-only' && representable;
	return option !== 'rich-only';
}

export function showModeSwitch(option: EditorModeOption): boolean {
	return option === 'rich-and-markdown';
}

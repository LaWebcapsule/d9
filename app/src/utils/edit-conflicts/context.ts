import { InjectionKey, getCurrentInstance, inject, provide } from 'vue';
import { getItemId } from './types';

type Key = string | number;

/**
 * The values the item drawers and relational interfaces loaded of the nested items edited on the page. Never saved,
 * only shown in the conflicts drawer, eg. when an edited item is gone.
 */
export class LoadedValues {
	private values = new Map<string, Record<string, any>>();

	get(collection: string, key: Key) {
		return this.values.get(getItemId({ collection, key }));
	}

	set(collection: string, key: Key, values: Record<string, any>) {
		this.values.set(getItemId({ collection, key }), values);
	}

	/** Keeps the values that are already there, eg. the ones of an item opened to edit it */
	setIfMissing(collection: string, key: Key, values: Record<string, any>) {
		if (!this.get(collection, key)) this.set(collection, key, values);
	}
}

export const LOADED_VALUES: InjectionKey<LoadedValues | null> = Symbol('loaded-values');

/**
 * Let the relational interfaces and item drawers below the current component add the conditions for detecting
 * conflicting changes to their edits, and record the values they load. Only for pages that show the reported
 * conflicts: `null` otherwise, which also turns the detection off for a page shown inside another one.
 */
export function provideDetectConflicts(detectConflicts: boolean): LoadedValues | null {
	const loadedValues = detectConflicts ? new LoadedValues() : null;
	if (getCurrentInstance()) provide(LOADED_VALUES, loadedValues);

	return loadedValues;
}

/**
 * Where to record the loaded values, `null` when the edits made here don't end up in a save that shows the reported
 * conflicts, eg. for extensions that render relational interfaces and save on their own: then no conditions are
 * added either
 */
export function useLoadedValues(): LoadedValues | null {
	return getCurrentInstance() ? inject(LOADED_VALUES, null) : null;
}

import { ref, watch } from 'vue';
import { parseJSON } from '@wbce-d9/utils';

type LocalStorageObjectType = string | number | boolean | object | null;

export function useLocalStorage(key: string, defaultValue: LocalStorageObjectType = null) {
	const internalKey = `directus-${key}`;
	const data = ref<LocalStorageObjectType>(null);

	function getValue(): LocalStorageObjectType {
		let rawExistingValue: string | null;

		try {
			rawExistingValue = localStorage.getItem(internalKey);
		} catch {
			// Storage unavailable (private mode, blocked site data)
			return defaultValue;
		}

		if (!rawExistingValue) return defaultValue;

		try {
			return parseJSON(rawExistingValue);
		} catch (e) {
			// eslint-disable-next-line no-console
			console.warn(`Couldn't parse value from local storage`, e);

			return defaultValue;
		}
	}

	function setValue(value: LocalStorageObjectType) {
		try {
			localStorage.setItem(internalKey, JSON.stringify(value));
		} catch (e) {
			// eslint-disable-next-line no-console
			console.warn(`Couldn't stringify and set value to local storage`, e);
		}
	}

	data.value = getValue();

	watch(data, () => {
		if (data.value == null) {
			try {
				localStorage.removeItem(internalKey);
			} catch {
				// Storage unavailable: nothing to remove
			}
		} else {
			setValue(data.value);
		}
	});

	return { data };
}

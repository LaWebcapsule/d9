/**
 * Reserved key for information about a change that is not part of the item itself, currently only `onlyIf`.
 * Only added to the payload when saving, never to the edits.
 */
export const META_KEY = '$__meta';

/**
 * Conditions of a change, by field: the API only saves it when the SHA-256 digest of the current value is the
 * digest of the base, the value the change is based on
 */
export type OnlyIf = Record<string, { _sha256: string }>;

export type ItemRef = {
	collection: string;
	/** `null` for a singleton that doesn't exist */
	key: string | number | null;
};

type ConflictOf = ItemRef & {
	action: 'update' | 'delete';
};

/**
 * Conflict as reported by the API in a 409 CONFLICT response
 */
export type EditConflict =
	| (ConflictOf & {
			/** Someone else changed the field: its current value isn't the base of the change anymore */
			type: 'changed';
			field: string;
			current: unknown;
	  })
	| (ConflictOf & {
			/** The item doesn't exist anymore or can't be read anymore, the API doesn't tell which */
			type: 'unavailable';
			field?: undefined;
			current?: undefined;
	  });

/**
 * `mine` keeps the local change (update / delete the row), `theirs` accepts the current state
 */
export type ConflictChoice = 'mine' | 'theirs';

/** The choice for each reported conflict. Conflicts without a choice keep the local change. */
export type ConflictChoices = Map<EditConflict, ConflictChoice>;

export function getChoice(choices: ConflictChoices, conflict: EditConflict): ConflictChoice {
	return choices.get(conflict) ?? 'mine';
}

export function getItemId(item: ItemRef) {
	return `${item.collection}:${item.key}`;
}

/** Keys from the URL are strings, and big integers can be read back as strings */
export function isSameKey(a: unknown, b: unknown): boolean {
	return String(a) === String(b);
}

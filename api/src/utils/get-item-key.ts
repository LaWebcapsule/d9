import type { Item } from '../types/index.js';

/** The primary key of an item given as its key, or as an object with it, like items to delete with conditions */
export function getItemKey(item: unknown, primaryKeyField: string): unknown {
	return item !== null && typeof item === 'object' ? (item as Item)[primaryKeyField] : item;
}

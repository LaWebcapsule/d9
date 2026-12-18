import { expect, test } from 'vitest';
import { getItemKey } from './get-item-key.js';

test('reads the key of an item given as its key or as an object', () => {
	expect(getItemKey(3, 'id')).toBe(3);
	expect(getItemKey({ id: 3, $__meta: { onlyIf: {} } }, 'id')).toBe(3);
	expect(getItemKey(null, 'id')).toBe(null);
});

import { expect, test } from 'vitest';
import { isSameKey } from './is-same-key.js';

test('compares keys as strings, without stripping leading zeros', () => {
	expect(isSameKey(1, '1')).toBe(true);
	expect(isSameKey('a', 'a')).toBe(true);
	expect(isSameKey(1, '01')).toBe(false);
	expect(isSameKey(1, 2)).toBe(false);
});

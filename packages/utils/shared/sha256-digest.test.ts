import { describe, expect, it } from 'vitest';
import { sha256Digest, stableStringify } from './sha256-digest.js';

describe('stableStringify', () => {
	it('sorts object keys at every level', () => {
		expect(stableStringify({ b: 1, a: { d: 2, c: [{ f: 1, e: 2 }] } })).toBe('{"a":{"c":[{"e":2,"f":1}],"d":2},"b":1}');
	});

	it('treats undefined as null', () => {
		expect(stableStringify(undefined)).toBe('null');
		expect(stableStringify({ a: undefined })).toBe('{"a":null}');
	});

	it('serializes dates as ISO strings', () => {
		expect(stableStringify(new Date('2026-01-01T00:00:00.000Z'))).toBe('"2026-01-01T00:00:00.000Z"');
	});

	it('sorts integer-like keys like any other key', () => {
		expect(stableStringify({ '2': 'b', '10': 'a', a: 1 })).toBe('{"10":"a","2":"b","a":1}');
	});

	it('keeps own __proto__ keys', () => {
		expect(stableStringify(JSON.parse('{"__proto__":{"x":1}}'))).toBe('{"__proto__":{"x":1}}');
		expect(stableStringify(JSON.parse('{"a":{"__proto__":1}}'))).toBe('{"a":{"__proto__":1}}');
	});

	it('serializes like JSON.stringify without keys to sort', () => {
		for (const value of ['Straße "x"', 7, 1.5, -0, true, false, NaN, [1, 'a', null], {}]) {
			expect(stableStringify(value)).toBe(JSON.stringify(value));
		}
	});
});

describe('sha256Digest', () => {
	it('returns a sha256 hex string', () => {
		expect(sha256Digest('abc')).toBe(sha256Digest('abc'));
		expect(sha256Digest('abc')).toMatch(/^[0-9a-f]{64}$/);
	});

	it('is independent of key order', () => {
		expect(sha256Digest({ a: 1, b: { c: 2, d: 3 } })).toBe(sha256Digest({ b: { d: 3, c: 2 }, a: 1 }));
	});

	it('distinguishes different values', () => {
		expect(sha256Digest('1')).not.toBe(sha256Digest(1));
		expect(sha256Digest(null)).not.toBe(sha256Digest(''));
		expect(sha256Digest([1, 2])).not.toBe(sha256Digest([2, 1]));
	});

	it('distinguishes objects with a __proto__ key from empty objects', () => {
		expect(sha256Digest(JSON.parse('{"__proto__":{"x":1}}'))).not.toBe(sha256Digest({}));
	});

	it('treats null and undefined the same', () => {
		expect(sha256Digest(null)).toBe(sha256Digest(undefined));
	});
});

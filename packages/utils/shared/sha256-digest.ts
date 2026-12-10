import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';

/**
 * Serialize a value to JSON with object keys sorted at every level, so structurally equal values
 * always produce the same string regardless of key order. Keys are sorted by their UTF-16 code units, including
 * integer-like keys (`"10"` before `"2"`), which `JSON.stringify` would put first in numeric order.
 */
export function stableStringify(value: unknown): string {
	if (value === undefined || value === null) return 'null';
	if (value instanceof Date) return JSON.stringify(value.toISOString());
	if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;

	if (typeof value === 'object') {
		// Own keys only, `__proto__` included: assigning it to a new object would change the prototype instead
		const entries = Object.keys(value)
			.sort()
			.map((key) => `${JSON.stringify(key)}:${stableStringify((value as Record<string, unknown>)[key])}`);

		return `{${entries.join(',')}}`;
	}

	return JSON.stringify(value) ?? 'null';
}

/**
 * Generate the SHA-256 hex digest of a (JSON compatible) value. Used to detect concurrent edits:
 * clients send the digest of the value they loaded (`_sha256` condition), the API compares it with the
 * digest of the current value
 */
export function sha256Digest(value: unknown): string {
	return bytesToHex(sha256(utf8ToBytes(stableStringify(value))));
}

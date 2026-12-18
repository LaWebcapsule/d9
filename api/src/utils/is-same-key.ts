/** Keys from the URL are strings, and big integers can be read back as strings */
export function isSameKey(a: unknown, b: unknown): boolean {
	return String(a) === String(b);
}

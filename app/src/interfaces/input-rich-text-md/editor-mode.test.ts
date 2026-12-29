import { afterEach, describe, expect, test, vi } from 'vitest';
import { canSwitchTo, MODE_STORAGE_KEY, resolveInitialMode, showModeSwitch, useStoredMode } from './editor-mode';
import { nextTick } from 'vue';

describe('resolveInitialMode', () => {
	test.each([
		// option, stored, representable, expected mode, fellBack
		['rich-and-markdown', undefined, true, 'rich', false],
		['rich-and-markdown', 'markdown', true, 'markdown', false],
		['rich-and-markdown', 'rich', false, 'markdown', true],
		['rich-and-markdown', undefined, false, 'markdown', true],
		['rich-only', 'markdown', true, 'rich', false],
		['rich-only', undefined, false, 'markdown', true],
		['markdown-only', 'rich', true, 'markdown', false],
		['markdown-only', undefined, false, 'markdown', false],
	] as const)('%s / stored=%s / representable=%s → %s', (option, stored, representable, mode, fellBack) => {
		expect(resolveInitialMode({ option, stored, isRepresentable: () => representable })).toEqual({ mode, fellBack });
	});

	test.each([
		['markdown-only', undefined],
		['markdown-only', 'rich'],
		['rich-and-markdown', 'markdown'],
	] as const)('%s / stored=%s does not check representability', (option, stored) => {
		const isRepresentable = vi.fn(() => true);
		resolveInitialMode({ option, stored, isRepresentable });
		expect(isRepresentable).not.toHaveBeenCalled();
	});
});

describe('canSwitchTo', () => {
	test('rich refused when content not representable', () => {
		expect(canSwitchTo('rich', { option: 'rich-and-markdown', representable: false })).toBe(false);
	});

	test('rich allowed when representable', () => {
		expect(canSwitchTo('rich', { option: 'rich-and-markdown', representable: true })).toBe(true);
	});

	test('markdown always allowed except rich-only', () => {
		expect(canSwitchTo('markdown', { option: 'rich-and-markdown', representable: true })).toBe(true);
		expect(canSwitchTo('markdown', { option: 'rich-only', representable: true })).toBe(false);
	});

	test('nothing allowed for markdown-only except markdown', () => {
		expect(canSwitchTo('rich', { option: 'markdown-only', representable: true })).toBe(false);
	});
});

test('showModeSwitch', () => {
	expect(showModeSwitch('rich-and-markdown')).toBe(true);
	expect(showModeSwitch('rich-only')).toBe(false);
	expect(showModeSwitch('markdown-only')).toBe(false);
});

describe('useStoredMode', () => {
	const storageKey = `directus-${MODE_STORAGE_KEY}`;

	afterEach(() => {
		localStorage.clear();
	});

	test('round-trips', async () => {
		useStoredMode().value = 'markdown';
		await nextTick();
		expect(localStorage.getItem(storageKey)).toBe('"markdown"');
		expect(useStoredMode().value).toBe('markdown');
	});

	test('nothing stored reads as undefined', () => {
		expect(useStoredMode().value).toBeUndefined();
	});

	test('invalid value reads as undefined', () => {
		localStorage.setItem(storageKey, '"bogus"');
		expect(useStoredMode().value).toBeUndefined();
	});
});

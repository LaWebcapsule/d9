import { afterEach, expect, test, vi } from 'vitest';

import { setFavicon } from '@/utils/set-favicon';
import { cssVar } from '@wbce-d9/utils/browser';

vi.mock('@wbce-d9/utils/browser', () => ({
	cssVar: vi.fn().mockReturnValue('#00aa00'),
}));

afterEach(() => {
	vi.restoreAllMocks();
});

/** Returns the markup setFavicon hands to innerHTML */
function getFaviconMarkup(color: string | null): string {
	const innerHTML = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML')!;

	const setInnerHTML = vi.spyOn(Element.prototype, 'innerHTML', 'set').mockImplementation(function (this: Element, v) {
		innerHTML.set!.call(this, v);
	});

	setFavicon(color);

	return setInnerHTML.mock.lastCall![0] as string;
}

test('Uses a valid hex project color', () => {
	expect(getFaviconMarkup('#FF0000')).toContain('fill: #FF0000;');
});

test('Falls back to the primary color without a project color', () => {
	expect(getFaviconMarkup(null)).toContain('fill: #00aa00;');
});

test('Does not write markup smuggled in through the project color', () => {
	const markup = getFaviconMarkup('red;}</style><img src=x onerror=alert(1)><style>');

	expect(markup).not.toContain('<img');
	expect(markup).toContain('fill: #00aa00;');
});

test('Does not write markup smuggled in through the primary color', () => {
	vi.mocked(cssVar).mockReturnValueOnce('red;}</style><img src=x onerror=alert(1)><style>');

	const markup = getFaviconMarkup(null);

	expect(markup).not.toContain('<img');
	expect(markup).toContain('fill: #6644ff;');
});

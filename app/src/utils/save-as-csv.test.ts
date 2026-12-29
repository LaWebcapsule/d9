import { createTestingPinia } from '@pinia/testing';
import { getSimpleHash } from '@wbce-d9/utils';
import { setActivePinia } from 'pinia';
import { beforeEach, expect, test, vi } from 'vitest';
import { ref } from 'vue';

import { cryptoStub } from '@/__utils__/crypto';

vi.stubGlobal('crypto', cryptoStub);

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));
vi.mock('json2csv', () => ({ parse: vi.fn(() => '') }));
vi.mock('@/composables/use-extension', () => ({ useExtension: () => ref(null) }));

// `author` is shown with a related-values display, which needs these related fields
vi.mock('@/utils/adjust-fields-for-displays', () => ({
	adjustFieldsForDisplays: (fields: string[]) =>
		fields.flatMap((field) => (field === 'author' ? ['author.first_name', 'author.last_name'] : [field])),
}));

import { parse } from 'json2csv';
import { saveAsCSV } from '@/utils/save-as-csv';

beforeEach(() => {
	setActivePinia(createTestingPinia({ createSpy: vi.fn }));
	vi.mocked(parse).mockClear();
});

function exportedRows() {
	return vi.mocked(parse).mock.calls[0]![0];
}

test('Reads aliased values from items queried with aliases (tabular layout)', async () => {
	const fields = ['title', 'author', 'category.name'];

	const item = {
		title: 'Hello',
		[getSimpleHash('author')]: { first_name: 'Ada', last_name: 'Lovelace' },
		[getSimpleHash('category.name')]: { name: 'News' },
	};

	await saveAsCSV('articles', fields, [item]);

	expect(exportedRows()).toEqual([
		{
			title: 'Hello',
			author: { first_name: 'Ada', last_name: 'Lovelace' },
			'category -> name': 'News',
		},
	]);
});

test('Reads values by field key from items queried without aliases (cards, calendar, map layouts)', async () => {
	const fields = ['title', 'author', 'category.name'];

	const item = {
		title: 'Hello',
		author: { first_name: 'Ada', last_name: 'Lovelace' },
		category: { name: 'News' },
	};

	await saveAsCSV('articles', fields, [item]);

	expect(exportedRows()).toEqual([
		{
			title: 'Hello',
			author: { first_name: 'Ada', last_name: 'Lovelace' },
			'category -> name': 'News',
		},
	]);
});

test('Keeps empty relations empty', async () => {
	const fields = ['category.name'];

	await saveAsCSV('articles', fields, [{ [getSimpleHash('category.name')]: null }]);

	expect(exportedRows()).toEqual([{ 'category -> name': undefined }]);
});

import { useFieldsStore } from '@/stores/fields';
import { usePermissionsStore } from '@/stores/permissions';
import { useRelationsStore } from '@/stores/relations';
import { useUserStore } from '@/stores/user';
import { createTestingPinia } from '@pinia/testing';
import { Field, Relation } from '@wbce-d9/types';
import { sha256Digest } from '@wbce-d9/utils';
import { setActivePinia } from 'pinia';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
	ConflictChoice,
	EditConflict,
	getOnlyIf,
	isRootConflict,
	provideDetectConflicts,
	resolveEditConflicts,
	stripMeta,
	unwrapLinks,
	walkEdits,
	withOnlyIf,
	withRelatedOnlyIf,
} from './edit-conflicts';

/** Builds the choices map from the conflicts and the choice of each, keeping the local change by default */
const choose = (conflicts: EditConflict[], choices: ConflictChoice[]) =>
	new Map<EditConflict, ConflictChoice>(
		conflicts.map((conflict, index): [EditConflict, ConflictChoice] => [conflict, choices[index] ?? 'mine'])
	);

function field(collection: string, name: string, type = 'string', primary = false, special?: string[]): Field {
	return {
		collection,
		field: name,
		name,
		type,
		schema: type === 'alias' ? null : { is_primary_key: primary },
		meta: special ? { special } : null,
	} as unknown as Field;
}

function mockSchema() {
	const fieldsStore = useFieldsStore();
	const relationsStore = useRelationsStore();

	fieldsStore.fields = [
		field('articles', 'id', 'integer', true),
		field('articles', 'title'),
		field('articles', 'author', 'uuid'),
		field('articles', 'translations', 'alias'),
		field('articles', 'blocks', 'alias'),
		field('articles', 'secret', 'string', false, ['conceal']),
		field('articles', 'password', 'hash', false, ['hash']),
		field('articles_blocks', 'id', 'integer', true),
		field('articles_blocks', 'articles_id', 'integer'),
		field('articles_blocks', 'collection'),
		field('articles_blocks', 'item'),
		field('heroes', 'id', 'integer', true),
		field('articles_translations', 'id', 'integer', true),
		field('articles_translations', 'articles_id', 'integer'),
		field('articles_translations', 'languages_code'),
		field('articles_translations', 'body', 'text'),
		field('languages', 'code', 'string', true),
		field('users', 'id', 'uuid', true),
	];

	relationsStore.relations = [
		{
			collection: 'articles',
			field: 'author',
			related_collection: 'users',
			meta: { one_field: null, junction_field: null },
		},
		{
			collection: 'articles_translations',
			field: 'articles_id',
			related_collection: 'articles',
			meta: { one_field: 'translations', junction_field: 'languages_code' },
		},
		{
			collection: 'articles_translations',
			field: 'languages_code',
			related_collection: 'languages',
			meta: { one_field: null, junction_field: 'articles_id' },
		},
		{
			collection: 'articles_blocks',
			field: 'articles_id',
			related_collection: 'articles',
			meta: { one_field: 'blocks', junction_field: 'item' },
		},
		{
			collection: 'articles_blocks',
			field: 'item',
			related_collection: null,
			meta: {
				one_field: null,
				junction_field: 'articles_id',
				one_collection_field: 'collection',
				one_allowed_collections: ['heroes'],
			},
		},
	] as unknown as Relation[];
}

beforeEach(() => {
	setActivePinia(createTestingPinia({ createSpy: vi.fn, stubActions: false }));
	mockSchema();
});

describe('getOnlyIf', () => {
	test('hashes the original values of the given fields', () => {
		expect(getOnlyIf('articles', { id: 1, title: 'Title' }, ['title'])).toEqual({
			title: { _sha256: sha256Digest('Title') },
		});
	});

	test('skips the primary key, alias fields, unknown fields and fields that were not loaded', () => {
		const original = { id: 1, title: 'Title', translations: [1, 2], unknown: 'x' };

		expect(getOnlyIf('articles', original, ['id', 'translations', 'unknown', 'author', '$__meta'])).toEqual({});
	});

	test('uses the foreign key of nested many-to-one values', () => {
		const original = { languages_code: { code: 'en' }, body: 'English' };

		expect(getOnlyIf('articles_translations', original, ['languages_code', 'body'])).toEqual({
			languages_code: { _sha256: sha256Digest('en') },
			body: { _sha256: sha256Digest('English') },
		});
	});

	test('skips concealed and hashed fields, the API does not return their values', () => {
		const original = { id: 1, title: 'Title', secret: '**********', password: '**********' };

		expect(getOnlyIf('articles', original, ['title', 'secret', 'password'])).toEqual({
			title: { _sha256: sha256Digest('Title') },
		});
	});

	test('uses the key of nested many-to-any values as a string, like it is stored', () => {
		const original = { id: 7, articles_id: 1, collection: 'heroes', item: { id: 5, name: 'Hero' } };

		expect(getOnlyIf('articles_blocks', original, ['collection', 'item'])).toEqual({
			collection: { _sha256: sha256Digest('heroes') },
			item: { _sha256: sha256Digest('5') },
		});
	});

	test('skips nested many-to-one values that were loaded without their primary key', () => {
		expect(getOnlyIf('articles', { id: 1, title: 'Title', author: { name: 'Alice' } }, ['title', 'author'])).toEqual({
			title: { _sha256: sha256Digest('Title') },
		});

		// The collection of a many-to-any item isn't known without the collection field
		expect(getOnlyIf('articles_blocks', { id: 7, item: { id: 5 } }, ['item'])).toEqual({});
	});

	describe('empty many-to-one values', () => {
		const original = { id: 1, title: null, author: null };

		function setReadPermission(permissions: Record<string, any> | null, admin = false) {
			useUserStore().currentUser = { role: { id: 'editor', admin_access: admin } } as any;

			usePermissionsStore().permissions = permissions
				? ([{ role: 'editor', collection: 'users', action: 'read', permissions, fields: ['*'] }] as any)
				: [];
		}

		test('are hashed when the user can read every related item', () => {
			setReadPermission({});

			expect(getOnlyIf('articles', original, ['title', 'author'])).toEqual({
				title: { _sha256: sha256Digest(null) },
				author: { _sha256: sha256Digest(null) },
			});

			setReadPermission(null, true);

			expect(getOnlyIf('articles', original, ['author'])).toEqual({ author: { _sha256: sha256Digest(null) } });
		});

		test('are skipped when the related item could be hidden from the user', () => {
			setReadPermission({ id: { _eq: '$CURRENT_USER' } });

			expect(getOnlyIf('articles', original, ['title', 'author'])).toEqual({ title: { _sha256: sha256Digest(null) } });

			setReadPermission(null);

			expect(getOnlyIf('articles', original, ['author'])).toEqual({});
		});
	});
});

describe('withOnlyIf', () => {
	const original = { id: 1, title: 'Title', author: 'a1' };

	test('adds the conditions for the edited fields', () => {
		expect(withOnlyIf('articles', original, { id: 1, title: 'Mine' })).toEqual({
			id: 1,
			title: 'Mine',
			$__meta: { onlyIf: { title: { _sha256: sha256Digest('Title') } } },
		});
	});

	test('keeps existing conditions, they belong to the values the user saw first', () => {
		const edits = { title: 'Mine', $__meta: { onlyIf: { title: { _sha256: sha256Digest('First') } } } };

		expect(withOnlyIf('articles', original, edits)).toEqual({
			title: 'Mine',
			$__meta: { onlyIf: { title: { _sha256: sha256Digest('First') } } },
		});
	});

	test('checks that an existing item still exists when only its nested items were changed', () => {
		const translations = { create: [{ body: 'New' }], update: [], delete: [] };

		expect(withOnlyIf('articles', original, { id: 1, translations })).toEqual({
			id: 1,
			translations,
			$__meta: { onlyIf: {} },
		});

		// Not for new items, and not for a reference to an item without changes
		expect(withOnlyIf('articles', {}, { translations })).toEqual({ translations });
		expect(withOnlyIf('articles', original, { id: 1 })).toEqual({ id: 1 });
	});

	test('keeps empty conditions, which check that the item still exists', () => {
		expect(withOnlyIf('articles', {}, { id: 2, $__meta: { onlyIf: {} } })).toEqual({ id: 2, $__meta: { onlyIf: {} } });
	});

	test('drops conditions of fields that are not edited anymore, and an empty meta key', () => {
		const edits = { id: 1, $__meta: { onlyIf: { title: { _sha256: sha256Digest('First') } } } };

		expect(withOnlyIf('articles', original, edits)).toEqual({ id: 1 });
	});
});

describe('withRelatedOnlyIf', () => {
	const original = { id: 1, title: 'Title' };
	const onlyIf = { title: { _sha256: sha256Digest('Title') } };

	test('bases the conditions on the loaded values of the same item, keys compared as strings', () => {
		expect(withRelatedOnlyIf('articles', original, { id: '1', title: 'Mine' })).toEqual({
			id: '1',
			title: 'Mine',
			$__meta: { onlyIf },
		});

		// The key of the edited item, when the edits don't contain it
		expect(withRelatedOnlyIf('articles', original, { title: 'Mine' }, 1)).toEqual({
			title: 'Mine',
			$__meta: { onlyIf },
		});
	});

	test("doesn't base them on the values of another item", () => {
		expect(withRelatedOnlyIf('articles', original, { id: 2, title: 'Mine' })).toEqual({ id: 2, title: 'Mine' });
	});
});

describe('isRootConflict', () => {
	test('compares the keys as strings, a singleton that is gone has none', () => {
		expect(isRootConflict({ collection: 'articles', key: '1' }, 'articles', 1)).toBe(true);
		expect(isRootConflict({ collection: 'articles', key: null }, 'articles', null)).toBe(true);
		expect(isRootConflict({ collection: 'articles', key: 2 }, 'articles', 1)).toBe(false);
		expect(isRootConflict({ collection: 'users', key: 1 }, 'articles', 1)).toBe(false);
		expect(isRootConflict({ collection: 'articles', key: 1 }, 'articles', null)).toBe(false);
	});
});

describe('loaded values', () => {
	test('setIfMissing keeps the values of an item opened to edit it', () => {
		const loadedValues = provideDetectConflicts(true)!;

		loadedValues.set('users', 1, { name: 'From the drawer' });
		loadedValues.setIfMissing('users', 1, { name: 'From the list' });
		loadedValues.setIfMissing('users', 2, { name: 'From the list' });

		expect(loadedValues.get('users', 1)).toEqual({ name: 'From the drawer' });
		expect(loadedValues.get('users', 2)).toEqual({ name: 'From the list' });
	});
});

describe('unwrapLinks', () => {
	test('gives the key of an item that is linked without changing it', () => {
		expect(unwrapLinks({ title: 'Mine', author: { id: 'u1', $__meta: { onlyIf: {} } } })).toEqual({
			title: 'Mine',
			author: 'u1',
		});
	});

	test('keeps items with changes and other objects', () => {
		const values = {
			author: { id: 'u1', name: 'Mine', $__meta: { onlyIf: {} } },
			settings: { theme: 'dark' },
			translations: { create: [], update: [{ id: 10, $__meta: { onlyIf: {} } }], delete: [] },
			empty: null,
		};

		expect(unwrapLinks(values)).toEqual(values);
	});
});

describe('stripMeta', () => {
	test('gives the key of a selected item, as without conditions', () => {
		expect(stripMeta('articles', { author: { id: 'u1', $__meta: { onlyIf: {} } } })).toEqual({ author: 'u1' });
	});

	test('removes base hashes at every level', () => {
		const edits = {
			title: 'Title',
			$__meta: { onlyIf: { title: 'hash' } },
			translations: {
				create: [],
				update: [{ id: 10, body: 'Body', $__meta: { onlyIf: { body: 'hash' } } }],
				delete: [11, { id: 12, $__meta: { onlyIf: { body: 'hash' } } }],
			},
		};

		expect(stripMeta('articles', edits)).toEqual({
			title: 'Title',
			translations: { create: [], update: [{ id: 10, body: 'Body' }], delete: [11, 12] },
		});
	});
});

describe('walkEdits', () => {
	test('visits nested items and alterations with their collection', () => {
		const items: string[] = [];
		const alterations: string[] = [];

		walkEdits(
			'articles',
			{
				title: 'Title',
				author: { id: 'u1', name: 'Jane' },
				translations: { create: [{ body: 'new' }], update: [{ id: 10, body: 'changed' }], delete: [11] },
			},
			{
				item: (collection, item) => items.push(`${collection}:${item.id ?? 'new'}`),
				alterations: (collection) => alterations.push(collection),
			}
		);

		expect(items).toEqual(['articles:new', 'users:u1', 'articles_translations:new', 'articles_translations:10']);
		expect(alterations).toEqual(['articles_translations']);
	});
});

describe('resolveEditConflicts: many-to-any reference', () => {
	const changed = (field: string, current: unknown): EditConflict => ({
		collection: 'articles_blocks',
		key: 7,
		action: 'update',
		type: 'changed',
		field,
		current,
	});

	const edits = () => ({
		blocks: {
			create: [],
			update: [
				{
					id: 7,
					collection: 'heroes',
					item: { id: 5, name: 'Mine' },
					$__meta: {
						onlyIf: { collection: { _sha256: sha256Digest('heroes') }, item: { _sha256: sha256Digest('5') } },
					},
				},
			],
			delete: [],
		},
	});

	const resolve = (conflicts: EditConflict[], choices: ConflictChoice[]) =>
		resolveEditConflicts({
			collection: 'articles',
			primaryKey: 1,
			edits: edits(),
			rootOnlyIf: {},
			conflicts,
			choices: choose(conflicts, choices),
			loadedValues: null,
		}).edits['blocks'].update[0];

	test('keeping their item keeps their collection', () => {
		const block = resolve([changed('item', '2')], ['theirs']);

		expect(block).not.toHaveProperty('collection');
		expect(block).not.toHaveProperty('item');
	});

	test('keeping my reference keeps both', () => {
		const block = resolve([changed('collection', 'code'), changed('item', '2')], ['mine', 'mine']);

		expect(block).toMatchObject({ collection: 'heroes', item: { id: 5, name: 'Mine' } });

		expect(block.$__meta.onlyIf).toEqual({
			collection: { _sha256: sha256Digest('code') },
			item: { _sha256: sha256Digest('2') },
		});
	});
});

describe('resolveEditConflicts: link of a nested item', () => {
	const movedTranslation: EditConflict = {
		collection: 'articles_translations',
		key: 10,
		action: 'update',
		type: 'changed',
		field: 'articles_id',
		current: 2,
	};

	const edits = () => ({
		translations: {
			create: [],
			update: [
				{
					id: 10,
					body: 'Mine',
					$__meta: { onlyIf: { body: { _sha256: sha256Digest('Body') }, articles_id: { _sha256: sha256Digest(1) } } },
				},
			],
			delete: [],
		},
	});

	const resolve = (choice: ConflictChoice) =>
		resolveEditConflicts({
			collection: 'articles',
			primaryKey: 1,
			edits: edits(),
			rootOnlyIf: {},
			conflicts: [movedTranslation],
			choices: choose([movedTranslation], [choice]),
			loadedValues: null,
		}).edits;

	test.each(['mine', 'theirs'] as const)(
		'drops the changes whatever the choice (%s), the item belongs to the other item now',
		(choice) => {
			expect(resolve(choice)).not.toHaveProperty('translations');
		}
	);
});

describe('resolveEditConflicts', () => {
	const changedTitle: EditConflict = {
		collection: 'articles',
		key: 1,
		action: 'update',
		type: 'changed',
		field: 'title',
		current: 'Theirs',
	};

	const changedBody: EditConflict = {
		collection: 'articles_translations',
		key: 10,
		action: 'update',
		type: 'changed',
		field: 'body',
		current: 'Their body',
	};

	const edits = () => ({
		title: 'Mine',
		translations: {
			create: [],
			update: [{ id: 10, body: 'My body', $__meta: { onlyIf: { body: { _sha256: sha256Digest('Body') } } } }],
			delete: [],
		},
	});

	function resolve(conflicts: EditConflict[], choices: ConflictChoice[], input = edits()) {
		return resolveEditConflicts({
			collection: 'articles',
			primaryKey: '1',
			edits: input,
			rootOnlyIf: {},
			conflicts,
			choices: choose(conflicts, choices),
			loadedValues: null,
		});
	}

	test('keeping mine checks against the current value on the next save', () => {
		const result = resolve([changedTitle, changedBody], ['mine', 'mine']);

		expect(result.edits.title).toBe('Mine');
		expect(result.rootOnlyIf).toEqual({ title: { _sha256: sha256Digest('Theirs') } });

		expect(result.edits.translations.update[0]).toEqual({
			id: 10,
			body: 'My body',
			$__meta: { onlyIf: { body: { _sha256: sha256Digest('Their body') } } },
		});
	});

	test('keeping theirs drops the field from the edits, their version is already saved', () => {
		const result = resolve([changedTitle, changedBody], ['theirs', 'theirs']);

		expect(result.edits).not.toHaveProperty('title');
		expect(result.rootOnlyIf).toEqual({});
		expect(result.edits.translations.update[0]).toEqual({ id: 10, $__meta: { onlyIf: {} } });
	});

	test('drops the changes to an unavailable nested item, whatever the choice', () => {
		const deleted: EditConflict = {
			collection: 'articles_translations',
			key: 10,
			action: 'update',
			type: 'unavailable',
		};

		for (const choice of ['mine', 'theirs'] as const) {
			const result = resolve([deleted], [choice]);
			expect(result.edits).not.toHaveProperty('translations');
		}
	});

	test('deletes a changed nested item anyway, or keeps it', () => {
		const deleteChanged: EditConflict = {
			collection: 'articles_translations',
			key: 11,
			action: 'delete',
			type: 'changed',
			field: 'body',
			current: 'Their body',
		};

		const input = () => ({
			translations: {
				create: [],
				update: [],
				delete: [9, { id: 11, $__meta: { onlyIf: { body: { _sha256: sha256Digest('Old') } } } }],
			},
		});

		// Deleting anyway doesn't need a check anymore
		const mine = resolve([deleteChanged], ['mine'], input() as any);
		expect(mine.edits.translations.delete).toEqual([9, 11]);

		const theirs = resolve([deleteChanged], ['theirs'], input() as any);
		expect(theirs.edits.translations.delete).toEqual([9]);
	});

	test('drops deleting a nested item that is gone already', () => {
		const deleteUnavailable: EditConflict = {
			collection: 'articles_translations',
			key: 11,
			action: 'delete',
			type: 'unavailable',
		};

		const input = { translations: { create: [], update: [], delete: [{ id: 11, $__meta: { onlyIf: {} } }] } };

		expect(resolve([deleteUnavailable], ['mine'], input as any).edits).not.toHaveProperty('translations');
	});

	test('drops the changes to an unavailable many-to-one item, whatever the choice', () => {
		const authorUnavailable: EditConflict = { collection: 'users', key: 'u1', action: 'update', type: 'unavailable' };

		const input = () => ({
			title: 'Mine',
			author: { id: 'u1', name: 'Jane Doe', $__meta: { onlyIf: { name: { _sha256: sha256Digest('Jane') } } } },
		});

		expect(resolve([authorUnavailable], ['mine'], input() as any).edits).toEqual({ title: 'Mine' });
		expect(resolve([authorUnavailable], ['theirs'], input() as any).edits).toEqual({ title: 'Mine' });
	});

	test('drops the new link to a selected many-to-many item that is gone, whatever the choice', () => {
		const languageUnavailable: EditConflict = {
			collection: 'languages',
			key: 'fr',
			action: 'update',
			type: 'unavailable',
		};

		const input = () => ({
			translations: {
				create: [
					{ articles_id: 1, languages_code: { code: 'fr', $__meta: { onlyIf: {} } } },
					{ articles_id: 1, languages_code: { code: 'de', $__meta: { onlyIf: {} } } },
				],
				update: [],
				delete: [],
			},
		});

		const expected = {
			translations: {
				create: [{ articles_id: 1, languages_code: { code: 'de', $__meta: { onlyIf: {} } } }],
				update: [],
				delete: [],
			},
		};

		expect(resolve([languageUnavailable], ['mine'], input() as any).edits).toEqual(expected);
		expect(resolve([languageUnavailable], ['theirs'], input() as any).edits).toEqual(expected);
	});

	test('drops the new link to a selected many-to-any item that is gone, whatever the choice', () => {
		const heroUnavailable: EditConflict = { collection: 'heroes', key: 5, action: 'update', type: 'unavailable' };
		const link = (id: number) => ({ articles_id: 1, collection: 'heroes', item: { id, $__meta: { onlyIf: {} } } });
		const input = (...ids: number[]) => ({ blocks: { create: ids.map(link), update: [], delete: [] } });

		for (const choice of ['mine', 'theirs'] as const) {
			expect(resolve([heroUnavailable], [choice], input(5, 6) as any).edits).toEqual(input(6));
			expect(resolve([heroUnavailable], [choice], input(5) as any).edits).toEqual({});
		}
	});

	test('does not change the passed edits', () => {
		const input = edits();
		resolve([changedTitle, changedBody], ['theirs', 'theirs'], input);
		expect(input).toEqual(edits());
	});
});

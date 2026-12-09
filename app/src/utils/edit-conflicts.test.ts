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
	EditConflict,
	getLoadedLists,
	getNewItemValues,
	getOnlyIf,
	resolveEditConflicts,
	stripMeta,
	walkEdits,
	withOnlyIf,
} from './edit-conflicts';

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

	test('drops conditions of fields that are not edited anymore, and an empty meta key', () => {
		const edits = { id: 1, $__meta: { onlyIf: { title: { _sha256: sha256Digest('First') } } } };

		expect(withOnlyIf('articles', original, edits)).toEqual({ id: 1 });
	});
});

describe('stripMeta', () => {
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

describe('getNewItemValues', () => {
	const loaded = {
		id: 1,
		title: 'Title',
		author: { id: 'u1', name: 'Jane' },
		secret: '**********',
		translations: [10, 11],
	};

	const edits = {
		title: 'Mine',
		$__meta: { onlyIf: { title: { _sha256: sha256Digest('Title') } } },
		translations: {
			create: [{ languages_code: 'fr', body: 'Nouveau' }],
			update: [{ id: 10, body: 'Changed', $__meta: { onlyIf: { body: { _sha256: sha256Digest('Body') } } } }],
			delete: [{ id: 11, $__meta: { onlyIf: {} } }],
		},
	};

	const loadedTranslations = [
		{ id: 10, articles_id: 1, languages_code: { code: 'en' }, body: 'Body' },
		{ id: 11, articles_id: 1, languages_code: { code: 'de' }, body: 'Inhalt' },
		{ id: 12, articles_id: 1, languages_code: { code: 'es' }, body: 'Cuerpo' },
	];

	beforeEach(() => {
		useUserStore().currentUser = { role: { id: 'admin', admin_access: true } } as any;
	});

	test('copies the loaded values and related items with the edits, as new items', () => {
		expect(getNewItemValues('articles', loaded, edits, { translations: loadedTranslations })).toEqual({
			title: 'Mine',
			author: 'u1',
			translations: {
				create: [
					{ languages_code: 'en', body: 'Changed' },
					{ languages_code: 'es', body: 'Cuerpo' },
					{ languages_code: 'fr', body: 'Nouveau' },
				],
				update: [],
				delete: [],
			},
		});
	});

	test('copies the loaded related items when they were not edited', () => {
		expect(getNewItemValues('articles', loaded, {}, { translations: loadedTranslations.slice(0, 1) })).toEqual({
			title: 'Title',
			author: 'u1',
			translations: { create: [{ languages_code: 'en', body: 'Body' }], update: [], delete: [] },
		});
	});

	test('keeps edited related items that no list loaded, to link them to the new item', () => {
		expect(getNewItemValues('articles', loaded, edits)).toEqual({
			title: 'Mine',
			author: 'u1',
			translations: {
				create: [{ languages_code: 'fr', body: 'Nouveau' }],
				update: [{ id: 10, body: 'Changed' }],
				delete: [],
			},
		});

		expect(getNewItemValues('articles', loaded, { title: 'Mine' })).toEqual({ title: 'Mine', author: 'u1' });
	});

	test('only keeps loaded values and edits of fields the user is allowed to create', () => {
		useUserStore().currentUser = { role: { id: 'editor', admin_access: false } } as any;

		usePermissionsStore().permissions = [
			{ role: 'editor', collection: 'articles', action: 'create', permissions: {}, fields: ['title'] },
		] as any;

		expect(getNewItemValues('articles', loaded, {})).toEqual({ title: 'Title' });

		expect(getNewItemValues('articles', loaded, edits, { translations: loadedTranslations })).toEqual({
			title: 'Mine',
		});
	});

	test('only copies related items the user is allowed to create', () => {
		useUserStore().currentUser = { role: { id: 'editor', admin_access: false } } as any;

		usePermissionsStore().permissions = [
			{ role: 'editor', collection: 'articles', action: 'create', permissions: {}, fields: ['*'] },
		] as any;

		// The new translation was created in the form, the loaded ones can't be copied
		expect(getNewItemValues('articles', loaded, edits, { translations: loadedTranslations })).toEqual({
			title: 'Mine',
			author: 'u1',
			translations: { create: [{ languages_code: 'fr', body: 'Nouveau' }], update: [], delete: [] },
		});
	});
});

describe('getLoadedLists', () => {
	test('gives the loaded lists of an item by field', () => {
		const items = [{ id: 10 }];

		const loadedLists = new Set([
			() => ({ collection: 'articles', key: 1, field: 'translations', items }),
			() => ({ collection: 'articles', key: 2, field: 'translations', items: [{ id: 20 }] }),
			() => null,
		]);

		expect(getLoadedLists(loadedLists, 'articles', '1')).toEqual({ translations: items });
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

	const resolve = (conflicts: EditConflict[], choices: ('mine' | 'theirs')[]) =>
		resolveEditConflicts({ collection: 'articles', primaryKey: 1, edits: edits(), rootOnlyIf: {}, conflicts, choices })
			.edits['blocks'].update[0];

	test('the choice for the collection applies to the item', () => {
		const block = resolve([changed('collection', 'code'), changed('item', '2')], ['theirs', 'mine']);

		expect(block).not.toHaveProperty('collection');
		expect(block).not.toHaveProperty('item');
	});

	test('keeping their item keeps their collection', () => {
		const block = resolve([changed('item', '2')], ['theirs']);

		expect(block).not.toHaveProperty('collection');
		expect(block).not.toHaveProperty('item');
	});

	test('keeping my reference keeps both', () => {
		const block = resolve([changed('collection', 'code'), changed('item', '2')], ['mine', 'theirs']);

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

	const resolve = (choice: 'mine' | 'theirs') =>
		resolveEditConflicts({
			collection: 'articles',
			primaryKey: 1,
			edits: edits(),
			rootOnlyIf: {},
			conflicts: [movedTranslation],
			choices: [choice],
		}).edits;

	test('keeping theirs drops the changes, the item belongs to the other item now', () => {
		expect(resolve('theirs')['translations'].update).toEqual([]);
	});

	test('keeping mine saves the changes and links the item back', () => {
		expect(resolve('mine')['translations'].update[0].$__meta.onlyIf.articles_id).toEqual({
			_sha256: sha256Digest(2),
		});
	});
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

	function resolve(conflicts: EditConflict[], choices: ('mine' | 'theirs')[], input = edits()) {
		return resolveEditConflicts({
			collection: 'articles',
			primaryKey: '1',
			edits: input,
			rootOnlyIf: {},
			conflicts,
			choices,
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

	test('restores an unavailable nested item with the local changes, or discards them', () => {
		const deleted: EditConflict = {
			collection: 'articles_translations',
			key: 10,
			action: 'update',
			type: 'unavailable',
		};

		const mine = resolve([deleted], ['mine']);
		expect(mine.edits.translations.update).toEqual([]);
		expect(mine.edits.translations.create).toEqual([{ body: 'My body' }]);

		const theirs = resolve([deleted], ['theirs']);
		expect(theirs.edits.translations.update).toEqual([]);
		expect(theirs.edits.translations.create).toEqual([]);
	});

	test('deletes a changed nested item anyway, or keeps it', () => {
		const deleteChanged: EditConflict = {
			collection: 'articles_translations',
			key: 11,
			action: 'delete',
			type: 'changed',
			field: 'body',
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

		expect(resolve([deleteUnavailable], ['mine'], input as any).edits.translations.delete).toEqual([]);
	});

	test('creates an unavailable many-to-one item again, or leaves the relation as it is', () => {
		const authorUnavailable: EditConflict = { collection: 'users', key: 'u1', action: 'update', type: 'unavailable' };

		const input = () => ({
			title: 'Mine',
			author: { id: 'u1', name: 'Jane Doe', $__meta: { onlyIf: { name: { _sha256: sha256Digest('Jane') } } } },
		});

		expect(resolve([authorUnavailable], ['mine'], input() as any).edits).toEqual({
			title: 'Mine',
			author: { name: 'Jane Doe' },
		});

		expect(resolve([authorUnavailable], ['theirs'], input() as any).edits).toEqual({ title: 'Mine' });
	});

	test('does not change the passed edits', () => {
		const input = edits();
		resolve([changedTitle, changedBody], ['theirs', 'theirs'], input);
		expect(input).toEqual(edits());
	});
});

import type { SchemaOverview } from '@wbce-d9/types';
import { sha256Digest, toArray } from '@wbce-d9/utils';
import type { Knex } from 'knex';
import knex from 'knex';
import { cloneDeep } from 'lodash-es';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import emitter from '../emitter.js';
import { ConflictException, ForbiddenException, InvalidPayloadException } from '../exceptions/index.js';
import { ItemsService } from '../services/items.js';
import { PayloadService } from '../services/payload.js';
import { reportConflicts, sha256DigestAsync, type Conflict } from './conflicts.js';

let db: Knex;

vi.mock('../env', async () => {
	const actual = (await vi.importActual('../env')) as { default: Record<string, any> };
	const MOCK_ENV = { ...actual.default, CACHE_AUTO_PURGE: false };
	return { default: MOCK_ENV, getEnv: () => MOCK_ENV };
});

vi.mock('../cache', () => ({
	getCache: vi.fn().mockReturnValue({ cache: null, systemCache: { clear: vi.fn() } }),
}));

vi.mock('../database/index', () => ({
	default: () => db,
	getDatabaseClient: () => 'sqlite',
}));

function field(name: string, type: string, extra: Record<string, any> = {}) {
	return {
		field: name,
		defaultValue: null,
		nullable: true,
		generated: false,
		type,
		dbType: type,
		precision: null,
		scale: null,
		special: [],
		note: null,
		alias: false,
		validation: null,
		...extra,
	};
}

const schema = {
	collections: {
		articles: {
			collection: 'articles',
			primary: 'id',
			singleton: false,
			note: null,
			sortField: null,
			accountability: null,
			fields: {
				id: field('id', 'integer', { nullable: false, defaultValue: 'AUTO_INCREMENT' }),
				title: field('title', 'string'),
				status: field('status', 'string'),
				meta: field('meta', 'json', { special: ['cast-json'] }),
				author: field('author', 'integer'),
				date_updated: field('date_updated', 'timestamp', { special: ['date-updated'] }),
				secret: field('secret', 'string', { special: ['conceal'] }),
				translations: field('translations', 'alias', { alias: true, special: ['translations'] }),
				comments: field('comments', 'alias', { alias: true, special: ['o2m'] }),
			},
		},
		comments: {
			collection: 'comments',
			primary: 'id',
			singleton: false,
			note: null,
			sortField: null,
			accountability: null,
			fields: {
				id: field('id', 'integer', { nullable: false, defaultValue: 'AUTO_INCREMENT' }),
				article: field('article', 'integer'),
				text: field('text', 'string'),
			},
		},
		authors: {
			collection: 'authors',
			primary: 'id',
			singleton: false,
			note: null,
			sortField: null,
			accountability: null,
			fields: {
				id: field('id', 'integer', { nullable: false, defaultValue: 'AUTO_INCREMENT' }),
				name: field('name', 'string'),
			},
		},
		articles_translations: {
			collection: 'articles_translations',
			primary: 'id',
			singleton: false,
			note: null,
			sortField: null,
			accountability: null,
			fields: {
				id: field('id', 'integer', { nullable: false, defaultValue: 'AUTO_INCREMENT' }),
				articles_id: field('articles_id', 'integer'),
				languages_code: field('languages_code', 'string'),
				body: field('body', 'text'),
			},
		},
		directus_activity: {
			collection: 'directus_activity',
			primary: 'id',
			singleton: false,
			note: null,
			sortField: null,
			accountability: null,
			fields: {
				id: field('id', 'integer', { nullable: false, defaultValue: 'AUTO_INCREMENT' }),
				action: field('action', 'string'),
				user: field('user', 'uuid'),
				collection: field('collection', 'string'),
				item: field('item', 'string'),
			},
		},
	},
	relations: [
		{
			collection: 'articles',
			field: 'author',
			related_collection: 'authors',
			schema: null,
			meta: {
				id: 2,
				many_collection: 'articles',
				many_field: 'author',
				one_collection: 'authors',
				one_field: null,
				one_allowed_collections: null,
				one_collection_field: null,
				one_deselect_action: 'nullify',
				junction_field: null,
				sort_field: null,
			},
		},
		{
			collection: 'articles_translations',
			field: 'articles_id',
			related_collection: 'articles',
			schema: null,
			meta: {
				id: 1,
				many_collection: 'articles_translations',
				many_field: 'articles_id',
				one_collection: 'articles',
				one_field: 'translations',
				one_allowed_collections: null,
				one_collection_field: null,
				one_deselect_action: 'delete',
				junction_field: null,
				sort_field: null,
			},
		},
		{
			collection: 'comments',
			field: 'article',
			related_collection: 'articles',
			schema: null,
			meta: {
				id: 3,
				many_collection: 'comments',
				many_field: 'article',
				one_collection: 'articles',
				one_field: 'comments',
				one_allowed_collections: null,
				one_collection_field: null,
				one_deselect_action: 'nullify',
				junction_field: null,
				sort_field: null,
			},
		},
	],
} as unknown as SchemaOverview;

const admin = { role: null, admin: true, user: 'ccd3fbd7-8dc0-4b0c-8a46-c8e3a63fdb08' };

function service(collection = 'articles') {
	return new ItemsService(collection, { knex: db, schema, accountability: admin });
}

function permission(collection: string, action: string, fields = ['*'], permissions: Record<string, any> = {}) {
	return { id: 1, role: 'editor', collection, action, permissions, validation: {}, presets: {}, fields };
}

function editorService(permissions: ReturnType<typeof permission>[], collection = 'articles') {
	return new ItemsService(collection, {
		knex: db,
		schema,
		accountability: { role: 'editor', admin: false, user: admin.user, permissions } as any,
	});
}

async function conflictOf(promise: Promise<unknown>): Promise<ConflictException> {
	const error = await promise.then(
		() => undefined,
		(err: ConflictException) => err
	);

	expect(error).toBeInstanceOf(ConflictException);
	return error!;
}

beforeAll(async () => {
	db = knex({ client: 'sqlite3', connection: { filename: ':memory:' }, useNullAsDefault: true });

	await db.schema.createTable('articles', (table) => {
		table.increments('id');
		table.string('title');
		table.string('status');
		table.text('meta');
		table.timestamp('date_updated');
		table.string('secret');
		table.integer('author');
	});

	await db.schema.createTable('directus_activity', (table) => {
		table.increments('id');
		table.string('action');
		table.uuid('user');
		table.string('collection');
		table.string('item');
	});

	await db.schema.createTable('authors', (table) => {
		table.increments('id');
		table.string('name');
	});

	await db.schema.createTable('articles_translations', (table) => {
		table.increments('id');
		table.integer('articles_id');
		table.string('languages_code');
		table.text('body');
	});

	await db.schema.createTable('comments', (table) => {
		table.increments('id');
		table.integer('article');
		table.string('text');
	});
});

afterAll(async () => {
	await db.destroy();
});

beforeEach(async () => {
	await db('articles').delete();
	await db('authors').delete();
	await db('articles_translations').delete();
	await db('directus_activity').delete();
	await db('comments').delete();

	await db('authors').insert({ id: 5, name: 'Jane' });

	await db('articles').insert({
		id: 1,
		title: 'Title',
		status: 'draft',
		meta: JSON.stringify({ b: 1, a: 2 }),
		author: 5,
	});

	await db('articles_translations').insert([
		{ id: 10, articles_id: 1, languages_code: 'en', body: 'English' },
		{ id: 11, articles_id: 1, languages_code: 'de', body: 'Deutsch' },
	]);

	await db('comments').insert({ id: 20, article: 1, text: 'Nice' });
});

describe('edit conflicts', () => {
	it('keeps last-write-wins behaviour without conditions', async () => {
		await db('articles').where({ id: 1 }).update({ title: 'Changed by someone else' });

		await service().updateOne(1, { title: 'Mine' }, { emitEvents: false });

		expect((await db('articles').first()).title).toBe('Mine');
	});

	it('saves when the current values meet the conditions', async () => {
		await service().updateOne(
			1,
			{
				title: 'Mine',
				meta: { a: 3 },
				$__meta: {
					onlyIf: { title: { _sha256: sha256Digest('Title') }, meta: { _sha256: sha256Digest({ a: 2, b: 1 }) } },
				},
			},
			{ emitEvents: false }
		);

		const row = await db('articles').first();
		expect(row.title).toBe('Mine');
		expect(JSON.parse(row.meta)).toEqual({ a: 3 });
	});

	it('rejects the whole save when a field was changed in the meantime', async () => {
		await db('articles').where({ id: 1 }).update({ title: 'Changed by someone else' });

		const error = await conflictOf(
			service().updateOne(
				1,
				{
					title: 'Mine',
					status: 'published',
					$__meta: {
						onlyIf: { title: { _sha256: sha256Digest('Title') }, status: { _sha256: sha256Digest('draft') } },
					},
				},
				{ emitEvents: false }
			)
		);

		expect(error.status).toBe(409);
		expect(error.code).toBe('CONFLICT');

		expect(error.extensions['conflicts']).toEqual([
			{
				collection: 'articles',
				key: 1,
				action: 'update',
				type: 'changed',
				field: 'title',
				current: 'Changed by someone else',
			},
		]);

		const row = await db('articles').first();
		expect(row.title).toBe('Changed by someone else');
		expect(row.status).toBe('draft');
	});

	it('ignores fields without a condition', async () => {
		await db('articles').where({ id: 1 }).update({ status: 'archived' });

		await service().updateOne(
			1,
			{ title: 'Mine', status: 'published', $__meta: { onlyIf: { title: { _sha256: sha256Digest('Title') } } } },
			{ emitEvents: false }
		);

		expect((await db('articles').first()).title).toBe('Mine');
	});

	it.each([
		['unknown fields', 'unknown'],
		['concealed fields', 'secret'],
		['alias fields', 'translations'],
	])('rejects conditions on %s', async (_title, field) => {
		await expect(
			service().updateOne(
				1,
				{ title: 'Mine', $__meta: { onlyIf: { [field]: { _sha256: sha256Digest(null) } } } },
				{ emitEvents: false }
			)
		).rejects.toThrow(InvalidPayloadException);

		expect((await db('articles').first()).title).toBe('Title');
	});

	it('checks system fields, like the date of the last update', async () => {
		await db('articles').where({ id: 1 }).update({ date_updated: '2026-11-13 10:00:00' });

		const error = await conflictOf(
			service().updateOne(
				1,
				{ title: 'Mine', $__meta: { onlyIf: { date_updated: { _eq: null } } } },
				{ emitEvents: false }
			)
		);

		expect(error.extensions['conflicts']).toMatchObject([{ field: 'date_updated', type: 'changed' }]);
		expect((await db('articles').first()).title).toBe('Title');
	});

	it('compares plain values with _eq', async () => {
		await service().updateOne(
			1,
			{
				title: 'Mine',
				$__meta: { onlyIf: { title: { _eq: 'Title' }, meta: { _eq: { a: 2, b: 1 } }, author: { _eq: 5 } } },
			},
			{ emitEvents: false }
		);

		expect((await db('articles').first()).title).toBe('Mine');

		const error = await conflictOf(
			service().updateOne(
				1,
				{ status: 'published', $__meta: { onlyIf: { title: { _eq: 'Title' }, meta: { _eq: { a: 2 } } } } },
				{ emitEvents: false }
			)
		);

		expect(error.extensions['conflicts']).toMatchObject([
			{ field: 'title', current: 'Mine' },
			{ field: 'meta', current: { a: 2, b: 1 } },
		]);
	});

	it('compares plain values exactly, whatever their type', async () => {
		await db('articles')
			.where({ id: 1 })
			.update({ meta: JSON.stringify(['b', 'a']) });

		const update = (onlyIf: Record<string, unknown>) =>
			service().updateOne(1, { status: 'published', $__meta: { onlyIf } }, { emitEvents: false });

		await update({ meta: { _eq: ['b', 'a'] }, author: { _eq: 5 } });

		expect((await conflictOf(update({ meta: { _eq: ['a', 'b'] } }))).extensions['conflicts']).toMatchObject([
			{ field: 'meta', current: ['b', 'a'] },
		]);

		expect((await conflictOf(update({ author: { _eq: '5' } }))).extensions['conflicts']).toMatchObject([
			{ field: 'author', current: 5 },
		]);
	});

	it.each([
		['a value instead of a condition', { title: 'Title' }],
		['an empty value', { title: null }],
		['another operator', { title: { _neq: 'Title' } }],
		['more than one operator', { title: { _sha256: sha256Digest('Title'), _eq: 'Title' } }],
		['a digest that is not a string', { title: { _sha256: 1 } }],
		['a digest that is not a SHA-256 hex digest', { title: { _sha256: 'Title' } }],
	])('rejects %s in the conditions', async (_title, onlyIf) => {
		await expect(service().updateOne(1, { title: 'Mine', $__meta: { onlyIf } }, { emitEvents: false })).rejects.toThrow(
			InvalidPayloadException
		);

		expect((await db('articles').first()).title).toBe('Title');
	});

	it('digests values like the clients do', async () => {
		const values = [null, undefined, '', 'Straße', 7, 1.5, true, ['b', 'a'], { b: 1, a: { d: [1, 2], c: null } }];

		for (const value of values) {
			expect(await sha256DigestAsync(value)).toBe(sha256Digest(value));
		}

		expect(await sha256DigestAsync(new Date('2026-11-13T10:00:00.000Z'))).toBe(
			sha256Digest('2026-11-13T10:00:00.000Z')
		);
	});

	it('only conflicts on the translation that was changed', async () => {
		await db('articles_translations').where({ id: 11 }).update({ body: 'Deutsch (geändert)' });

		await service().updateOne(
			1,
			{
				translations: {
					create: [],
					update: [
						{ id: 10, body: 'English (mine)', $__meta: { onlyIf: { body: { _sha256: sha256Digest('English') } } } },
					],
					delete: [],
				},
			},
			{ emitEvents: false }
		);

		expect((await db('articles_translations').where({ id: 10 }).first()).body).toBe('English (mine)');
	});

	it('collects conflicts of all levels and rolls back everything', async () => {
		await db('articles').where({ id: 1 }).update({ title: 'Changed by someone else' });
		await db('articles_translations').where({ id: 11 }).update({ body: 'Deutsch (geändert)' });

		const error = await conflictOf(
			service().updateOne(
				1,
				{
					title: 'Mine',
					$__meta: { onlyIf: { title: { _sha256: sha256Digest('Title') } } },
					translations: {
						create: [{ languages_code: 'fr', body: 'Français' }],
						update: [
							{ id: 10, body: 'English (mine)', $__meta: { onlyIf: { body: { _sha256: sha256Digest('English') } } } },
							{ id: 11, body: 'Deutsch (mine)', $__meta: { onlyIf: { body: { _sha256: sha256Digest('Deutsch') } } } },
						],
						delete: [],
					},
				},
				{ emitEvents: false }
			)
		);

		expect(error.extensions['conflicts']).toMatchObject([
			{ collection: 'articles', key: 1, field: 'title', type: 'changed' },
			{ collection: 'articles_translations', key: 11, field: 'body', type: 'changed', current: 'Deutsch (geändert)' },
		]);

		expect((await db('articles').first()).title).toBe('Changed by someone else');
		expect((await db('articles_translations').where({ id: 10 }).first()).body).toBe('English');
		expect(await db('articles_translations').where({ languages_code: 'fr' })).toHaveLength(0);
	});

	it('reports a conflict when an edited translation was deleted in the meantime', async () => {
		await db('articles_translations').where({ id: 10 }).delete();

		const error = await conflictOf(
			service().updateOne(
				1,
				{
					translations: {
						create: [],
						update: [
							{ id: 10, body: 'English (mine)', $__meta: { onlyIf: { body: { _sha256: sha256Digest('English') } } } },
						],
						delete: [],
					},
				},
				{ emitEvents: false }
			)
		);

		expect(error.extensions['conflicts']).toMatchObject([
			{ collection: 'articles_translations', key: 10, action: 'update', type: 'unavailable' },
		]);

		// Not created again
		expect(await db('articles_translations').where({ id: 10 })).toHaveLength(0);
	});

	it('reports a conflict when an edited many-to-one item was deleted in the meantime', async () => {
		await db('authors').where({ id: 5 }).delete();

		const error = await conflictOf(
			service().updateOne(
				1,
				{ author: { id: 5, name: 'Jane Doe', $__meta: { onlyIf: { name: { _sha256: sha256Digest('Jane') } } } } },
				{ emitEvents: false }
			)
		);

		expect(error.extensions['conflicts']).toMatchObject([{ collection: 'authors', key: 5, type: 'unavailable' }]);
		expect(await db('authors')).toHaveLength(0);
	});

	describe('conditional deletes', () => {
		const deleteEnglish = {
			translations: {
				create: [],
				update: [],
				delete: [
					{
						id: 10,
						$__meta: {
							onlyIf: { body: { _sha256: sha256Digest('English') }, languages_code: { _sha256: sha256Digest('en') } },
						},
					},
				],
			},
		};

		it('mixes keys with and without conditions', async () => {
			await db('articles_translations').where({ id: 11 }).update({ body: 'Deutsch (geändert)' });

			await service().updateOne(
				1,
				{ translations: { ...deleteEnglish.translations, delete: [...deleteEnglish.translations.delete, 11] } },
				{ emitEvents: false }
			);

			expect(await db('articles_translations')).toHaveLength(0);
		});

		it('deletes a row that is unchanged', async () => {
			await service().updateOne(1, deleteEnglish, { emitEvents: false });

			expect(await db('articles_translations').where({ id: 10 })).toHaveLength(0);
		});

		it('rejects deleting a row that was changed in the meantime', async () => {
			await db('articles_translations').where({ id: 10 }).update({ body: 'English (changed)' });

			const error = await conflictOf(service().updateOne(1, deleteEnglish, { emitEvents: false }));

			expect(error.extensions['conflicts']).toMatchObject([
				{ collection: 'articles_translations', key: 10, action: 'delete', type: 'changed', field: 'body' },
			]);

			expect(await db('articles_translations').where({ id: 10 })).toHaveLength(1);
		});

		it('reports a row that is already gone', async () => {
			await db('articles_translations').where({ id: 10 }).delete();

			const error = await conflictOf(service().updateOne(1, deleteEnglish, { emitEvents: false }));

			// Can't be told apart from a row the user isn't allowed to read
			expect(error.extensions['conflicts']).toEqual([
				{ collection: 'articles_translations', key: 10, action: 'delete', type: 'unavailable' },
			]);
		});

		it.each([
			['without a primary key', { $__meta: { onlyIf: {} } }],
			['with other fields', { id: 10, body: 'x', $__meta: { onlyIf: {} } }],
			['with invalid conditions', { id: 10, $__meta: { onlyIf: { body: 'English' } } }],
		])('rejects an item to delete %s', async (_title, item) => {
			await expect(
				service().updateOne(1, { translations: { create: [], update: [], delete: [item] } }, { emitEvents: false })
			).rejects.toThrow(InvalidPayloadException);

			expect(await db('articles_translations')).toHaveLength(2);
		});

		it('checks the conditions directly on deleteMany', async () => {
			await db('articles_translations').where({ id: 10 }).update({ body: 'English (changed)' });

			const error = await conflictOf(
				service('articles_translations').deleteMany([10, 11], {
					emitEvents: false,
					deleteConditions: [
						{ key: 10, onlyIf: { body: { _eq: 'English' } } },
						{ key: 999, onlyIf: { body: { _eq: 'x' } } },
					],
				})
			);

			expect(error.extensions['conflicts']).toEqual([
				{
					collection: 'articles_translations',
					key: 10,
					action: 'delete',
					type: 'changed',
					field: 'body',
					current: 'English (changed)',
				},
				{ collection: 'articles_translations', key: 999, action: 'delete', type: 'unavailable' },
			]);

			expect(await db('articles_translations')).toHaveLength(2);
		});

		describe('of items that are only removed from the list', () => {
			const removeComment = (text: string) => ({
				comments: {
					create: [],
					update: [],
					delete: [{ id: 20, $__meta: { onlyIf: { text: { _eq: text } } } }],
				},
			});

			it('removes an unchanged item', async () => {
				await service().updateOne(1, removeComment('Nice'), { emitEvents: false });

				expect((await db('comments').first()).article).toBeNull();
			});

			it('does not run update filters for removing an item that was changed in the meantime', async () => {
				await db('comments').where({ id: 20 }).update({ text: 'Nice (changed)' });

				const filter = vi.fn((payload: unknown) => payload);
				emitter.onFilter('comments.items.update', filter);

				try {
					await conflictOf(service().updateOne(1, removeComment('Nice')));

					expect(filter).not.toHaveBeenCalled();
				} finally {
					emitter.offFilter('comments.items.update', filter);
				}
			});

			it('rejects removing an item that was changed in the meantime', async () => {
				await db('comments').where({ id: 20 }).update({ text: 'Nice (changed)' });

				const error = await conflictOf(service().updateOne(1, removeComment('Nice'), { emitEvents: false }));

				expect(error.extensions['conflicts']).toMatchObject([
					{ collection: 'comments', key: 20, action: 'delete', type: 'changed', field: 'text' },
				]);

				expect((await db('comments').first()).article).toBe(1);
			});
		});
	});

	it('collects the conflicts of all items in a batch update', async () => {
		await db('articles').insert({ id: 2, title: 'Second', status: 'draft' });
		await db('articles').update({ status: 'archived' });

		const error = await conflictOf(
			service().updateBatch(
				[
					{ id: 1, status: 'published', $__meta: { onlyIf: { status: { _sha256: sha256Digest('draft') } } } },
					{ id: 2, status: 'published', $__meta: { onlyIf: { status: { _sha256: sha256Digest('draft') } } } },
				],
				{ emitEvents: false }
			)
		);

		expect(error.extensions['conflicts']).toMatchObject([
			{ key: 1, field: 'status' },
			{ key: 2, field: 'status' },
		]);

		expect(await db('articles').where({ status: 'published' })).toHaveLength(0);
	});

	it('only sends the update actions of a batch once all items are saved', async () => {
		await db('articles').insert({ id: 2, title: 'Second', status: 'draft' });
		await db('articles').where({ id: 2 }).update({ status: 'archived' });

		const emitAction = vi.spyOn(emitter, 'emitAction');

		const updateActions = () =>
			emitAction.mock.calls.filter(([event]) => toArray(event as string | string[]).includes('items.update'));

		try {
			await conflictOf(
				service().updateBatch([
					{ id: 1, status: 'published', $__meta: { onlyIf: { status: { _eq: 'draft' } } } },
					{ id: 2, status: 'published', $__meta: { onlyIf: { status: { _eq: 'draft' } } } },
				])
			);

			expect(updateActions()).toEqual([]);

			await service().updateBatch([{ id: 1, status: 'published', $__meta: { onlyIf: { status: { _eq: 'draft' } } } }]);

			expect(updateActions()).toEqual([
				[['items.update', 'articles.items.update'], expect.objectContaining({ keys: [1] }), expect.anything()],
			]);
		} finally {
			emitAction.mockRestore();
		}
	});

	it('reports the conflicts when a later write of the same save fails', async () => {
		const error = await conflictOf(
			service().updateOne(
				1,
				{
					title: 'Mine',
					// The primary key exists already, inserting it fails
					translations: { create: [{ id: 10, body: 'Duplicate' }], update: [], delete: [] },
					$__meta: { onlyIf: { title: { _eq: 'Changed by someone else' } } },
				},
				{ emitEvents: false }
			)
		);

		expect(error.extensions['conflicts']).toMatchObject([{ collection: 'articles', key: 1, field: 'title' }]);
		expect((await db('articles').first()).title).toBe('Title');
	});

	it('rejects conditions on fields a read hook removes', async () => {
		const removeTitle = (items: unknown) => (items as Record<string, any>[]).map(({ title: _title, ...item }) => item);

		emitter.onFilter('articles.items.read', removeTitle);

		try {
			await expect(
				service().updateOne(1, { status: 'published', $__meta: { onlyIf: { title: { _eq: null } } } })
			).rejects.toBeInstanceOf(ForbiddenException);

			expect((await db('articles').first()).status).toBe('draft');
		} finally {
			emitter.offFilter('articles.items.read', removeTitle);
		}
	});

	it('does not link a nested many-to-one item that is gone', async () => {
		await db('authors').where({ id: 5 }).delete();

		const conflicts: Conflict[] = [];

		const { payload } = await new PayloadService('articles', { knex: db, schema, accountability: admin }).processM2O(
			{ title: 'Mine', author: { id: 5, name: 'Jane Doe', $__meta: { onlyIf: {} } } },
			{ conflicts, emitEvents: false }
		);

		// The parent pointing to it would fail on the foreign key before the conflict is reported
		expect(payload).toEqual({ title: 'Mine' });
		expect(conflicts).toEqual([{ collection: 'authors', key: 5, action: 'update', type: 'unavailable' }]);
	});

	describe('singletons', () => {
		beforeEach(async () => {
			await db('articles').delete();
		});

		it('reports a singleton that is gone instead of creating one with only the changes', async () => {
			const error = await conflictOf(
				service().upsertSingleton({ title: 'Mine', $__meta: { onlyIf: {} } }, { emitEvents: false })
			);

			expect(error.extensions['conflicts']).toEqual([
				{ collection: 'articles', key: null, action: 'update', type: 'unavailable' },
			]);

			expect(await db('articles')).toHaveLength(0);
		});

		it('reports a singleton the user cannot read like one that is gone', async () => {
			await db('articles').insert({ id: 3, title: 'Hidden', status: 'draft' });

			const reader = editorService([
				permission('articles', 'read', ['*'], { status: { _eq: 'published' } }),
				permission('articles', 'update'),
			]);

			const updateOne = vi.spyOn(reader, 'updateOne');

			const error = await conflictOf(reader.upsertSingleton({ title: 'Mine', $__meta: { onlyIf: {} } }));

			// Neither whether it exists nor its primary key
			expect(error.extensions['conflicts']).toEqual([
				{ collection: 'articles', key: null, action: 'update', type: 'unavailable' },
			]);

			// Found with the user's permissions, so the primary key never reaches the update
			expect(updateOne).not.toHaveBeenCalled();
			expect((await db('articles').first()).title).toBe('Hidden');
		});

		it('reports the primary key of a singleton the user can read that has changed', async () => {
			await db('articles').insert({ id: 3, title: 'Current', status: 'published' });

			const reader = editorService([
				permission('articles', 'read', ['*'], { status: { _eq: 'published' } }),
				permission('articles', 'update'),
			]);

			const error = await conflictOf(
				reader.upsertSingleton({ title: 'Mine', $__meta: { onlyIf: { title: { _eq: 'Previous' } } } })
			);

			expect(error.extensions['conflicts']).toEqual([
				{ collection: 'articles', key: 3, action: 'update', type: 'changed', field: 'title', current: 'Current' },
			]);
		});

		it('updates a singleton the user can read when the conditions are met', async () => {
			await db('articles').insert({ id: 3, title: 'Current', status: 'published' });

			const reader = editorService([
				permission('articles', 'read', ['*'], { status: { _eq: 'published' } }),
				permission('articles', 'update'),
			]);

			await reader.upsertSingleton({ title: 'Mine', $__meta: { onlyIf: { title: { _eq: 'Current' } } } });

			expect((await db('articles').first()).title).toBe('Mine');
		});

		it('creates a singleton that does not exist without conditions', async () => {
			await service().upsertSingleton({ title: 'Mine' }, { emitEvents: false });

			expect(await db('articles')).toMatchObject([{ title: 'Mine' }]);
		});
	});

	it.each([
		['was deleted in the meantime', 1],
		['never existed', 999],
	])('reports a conflict when the item %s', async (_title, key) => {
		await db('articles').where({ id: 1 }).delete();

		const error = await conflictOf(
			service().updateOne(
				key,
				{ title: 'Mine', $__meta: { onlyIf: { title: { _sha256: sha256Digest('Title') } } } },
				{ emitEvents: false }
			)
		);

		expect(error.extensions['conflicts']).toEqual([
			{ collection: 'articles', key, action: 'update', type: 'unavailable' },
		]);
	});

	it('only reports the item when it is gone, not its nested items', async () => {
		await db('articles').where({ id: 1 }).delete();

		const error = await conflictOf(
			service().updateOne(
				1,
				{
					translations: {
						create: [{ languages_code: 'fr', body: 'Nouveau' }],
						update: [{ id: 10, body: 'Mine', $__meta: { onlyIf: { body: { _eq: 'English' } } } }],
						delete: [],
					},
					$__meta: { onlyIf: {} },
				},
				{ emitEvents: false }
			)
		);

		expect(error.extensions['conflicts']).toEqual([
			{ collection: 'articles', key: 1, action: 'update', type: 'unavailable' },
		]);

		expect(await db('articles_translations').where({ id: 10 }).first()).toMatchObject({ body: 'English' });
		expect(await db('articles_translations').where({ languages_code: 'fr' })).toHaveLength(0);
	});

	it('ignores conditions when creating an item', async () => {
		await service().createOne(
			{ id: 2, title: 'New', $__meta: { onlyIf: { title: { _sha256: sha256Digest('Other') } } } },
			{ emitEvents: false }
		);

		expect((await db('articles').where({ id: 2 }).first()).title).toBe('New');
	});

	it('checks nested many-to-one items', async () => {
		await db('authors').where({ id: 5 }).update({ name: 'Jane (changed)' });

		const error = await conflictOf(
			service().updateOne(
				1,
				{
					title: 'Mine',
					author: { id: 5, name: 'Jane Doe', $__meta: { onlyIf: { name: { _sha256: sha256Digest('Jane') } } } },
				},
				{ emitEvents: false }
			)
		);

		expect(error.extensions['conflicts']).toMatchObject([
			{ collection: 'authors', key: 5, field: 'name', current: 'Jane (changed)' },
		]);

		expect((await db('articles').first()).title).toBe('Title');
	});

	it('rejects unknown keys in the reserved meta key', async () => {
		await expect(
			service().updateOne(1, { title: 'Mine', $__meta: { deleteOnlyIf: {} } }, { emitEvents: false })
		).rejects.toThrow(InvalidPayloadException);

		await expect(
			service().updateOne(
				1,
				{ translations: { create: [], update: [], delete: [10], $__meta: { onlyIf: {} } } },
				{ emitEvents: false }
			)
		).rejects.toThrow(InvalidPayloadException);
	});

	describe('permissions', () => {
		it('rejects conditions on fields the user is not allowed to read', async () => {
			const editor = editorService([
				permission('articles', 'read', ['id', 'status']),
				permission('articles', 'update'),
			]);

			// Ignoring the condition would suggest that it was checked
			await expect(
				editor.updateOne(
					1,
					{ status: 'published', $__meta: { onlyIf: { title: { _sha256: sha256Digest('Title') } } } },
					{ emitEvents: false }
				)
			).rejects.toThrow(ForbiddenException);

			expect((await db('articles').first()).status).toBe('draft');
		});

		it.each([
			['unknown fields', 'unknown', ['*']],
			['concealed fields', 'secret', ['*']],
			['alias fields', 'translations', ['*']],
			['unknown fields with limited read access', 'unknown', ['id', 'title']],
			['concealed fields the user is not allowed to read', 'secret', ['id', 'title']],
		])('does not tell users anything about %s', async (_title, field, fields) => {
			const editor = editorService([permission('articles', 'read', fields), permission('articles', 'update')]);

			const update = (onlyIf: Record<string, unknown>) =>
				editor.updateOne(1, { title: 'Mine', $__meta: { onlyIf } }, { emitEvents: false });

			// Users who can read every field already know which ones exist and which ones are sensitive
			const readable = fields.includes('*');

			await expect(update({ [field]: { _sha256: sha256Digest(null) } })).rejects.toThrow(
				readable ? InvalidPayloadException : ForbiddenException
			);

			// Without read access, any field is the same
			const noRead = editorService([permission('articles', 'update')]);

			await expect(
				noRead.updateOne(
					1,
					{ title: 'Mine', $__meta: { onlyIf: { [field]: { _sha256: sha256Digest(null) } } } },
					{ emitEvents: false }
				)
			).rejects.toThrow(ForbiddenException);

			expect((await db('articles').first()).title).toBe('Title');
		});

		it('rejects conditions on fields the user cannot read in nested deletes before validating them', async () => {
			const editor = editorService([
				permission('articles', 'read'),
				permission('articles', 'update'),
				permission('articles_translations', 'read', ['id', 'body']),
				permission('articles_translations', 'delete'),
			]);

			for (const field of ['unknown', 'languages_code']) {
				await expect(
					editor.updateOne(
						1,
						{
							translations: {
								create: [],
								update: [],
								delete: [{ id: 10, $__meta: { onlyIf: { [field]: { _eq: null } } } }],
							},
						},
						{ emitEvents: false }
					)
				).rejects.toThrow(ForbiddenException);
			}

			expect(await db('articles_translations')).toHaveLength(2);
		});

		it('rejects conditions without read access to the collection', async () => {
			const editor = editorService([permission('articles', 'update')]);

			await expect(
				editor.updateOne(1, { status: 'published', $__meta: { onlyIf: {} } }, { emitEvents: false })
			).rejects.toThrow(ForbiddenException);
		});

		it('reports items the user is not allowed to read like deleted items', async () => {
			const editor = editorService([
				permission('articles', 'read'),
				permission('articles', 'update'),
				permission('articles_translations', 'read', ['*'], { languages_code: { _eq: 'de' } }),
				permission('articles_translations', 'update'),
				permission('articles_translations', 'delete'),
			]);

			const translationConflicts = async (key: number, action: 'update' | 'delete') => {
				const item = { id: key, $__meta: { onlyIf: { body: { _sha256: sha256Digest('guess') } } } };

				const translations =
					action === 'update'
						? { create: [], update: [{ ...item, body: 'Mine' }], delete: [] }
						: { create: [], update: [], delete: [item] };

				const error = await conflictOf(editor.updateOne(1, { translations }, { emitEvents: false }));
				return error.extensions['conflicts'];
			};

			const hidden = [await translationConflicts(10, 'update'), await translationConflicts(10, 'delete')];

			await db('articles_translations').where({ id: 10 }).delete();

			const deleted = [await translationConflicts(10, 'update'), await translationConflicts(10, 'delete')];

			// A deleted item and an item that can't be read can't be told apart
			expect(hidden).toEqual(deleted);

			expect(hidden[0]).toEqual([
				{ collection: 'articles_translations', key: 10, action: 'update', type: 'unavailable' },
			]);
		});

		it('only deletes unchanged items the user is allowed to read', async () => {
			const editor = editorService([
				permission('articles', 'read'),
				permission('articles', 'update'),
				permission('articles_translations', 'read', ['*'], { languages_code: { _eq: 'de' } }),
				permission('articles_translations', 'delete'),
			]);

			await conflictOf(
				editor.updateOne(
					1,
					{
						translations: {
							create: [],
							update: [],
							delete: [{ id: 10, $__meta: { onlyIf: { body: { _sha256: sha256Digest('English') } } } }],
						},
					},
					{ emitEvents: false }
				)
			);

			expect(await db('articles_translations').where({ id: 10 })).toHaveLength(1);
		});

		it.each([
			['a filtered read permission', [permission('articles', 'read', ['*'], { status: { _eq: 'draft' } })]],
			['no read permission', []],
		])('does not tell users with %s whether an item exists', async (_title, permissions) => {
			await db('articles').where({ id: 1 }).update({ status: 'published' });

			const update = async (key: number) => {
				const error = await editorService([...permissions, permission('articles', 'update')])
					.updateOne(key, { title: 'Mine', $__meta: { onlyIf: {} } }, { emitEvents: false })
					.catch((error) => error);

				const conflicts = error.extensions?.conflicts?.map(
					({ key: _key, ...conflict }: Record<string, unknown>) => conflict
				);

				return { name: error.constructor.name, conflicts };
			};

			expect(await update(1)).toEqual(await update(999));
		});

		it('reports errors found before the update only to users allowed to make it', async () => {
			const error = new InvalidPayloadException('Email is already in use');
			const update = { title: 'Mine', $__meta: { onlyIf: {} } };

			const reader = editorService([permission('articles', 'read')]);

			await expect(
				reader.updateOne(1, update, { emitEvents: false, preMutationException: error })
			).rejects.toBeInstanceOf(ForbiddenException);

			const editor = editorService([permission('articles', 'read'), permission('articles', 'update')]);

			await expect(editor.updateOne(1, update, { emitEvents: false, preMutationException: error })).rejects.toBe(error);
		});

		it('only runs delete filters for conditional deletions the user is allowed to make', async () => {
			const filter = vi.fn((keys: unknown) => keys);
			emitter.onFilter('articles_translations.items.delete', filter);

			try {
				const editor = editorService([
					permission('articles', 'read'),
					permission('articles', 'update'),
					permission('articles_translations', 'read'),
				]);

				await expect(
					editor.updateOne(1, {
						translations: {
							create: [],
							update: [],
							delete: [{ id: 10, $__meta: { onlyIf: { body: { _eq: 'English' } } } }],
						},
					})
				).rejects.toBeInstanceOf(ForbiddenException);

				expect(filter).not.toHaveBeenCalled();
				expect(await db('articles_translations')).toHaveLength(2);
			} finally {
				emitter.offFilter('articles_translations.items.delete', filter);
			}
		});

		it('does not tell users who cannot read a singleton whether it exists', async () => {
			const reader = editorService([permission('articles', 'update'), permission('articles', 'create')]);
			const update = { title: 'Mine', $__meta: { onlyIf: {} } };

			const existing = await reader.upsertSingleton(update, { emitEvents: false }).catch((error) => error);

			await db('articles').delete();

			const missing = await reader.upsertSingleton(update, { emitEvents: false }).catch((error) => error);

			expect(existing).toBeInstanceOf(ForbiddenException);
			expect(missing).toBeInstanceOf(ForbiddenException);
		});

		it('counts conditional deletions in validation rules, whatever the primary key of the items', async () => {
			const codeSchema = cloneDeep(schema);
			codeSchema.collections['articles_translations']!.primary = 'languages_code';

			const editor = new ItemsService('articles', {
				knex: db,
				schema: codeSchema,
				accountability: {
					role: 'editor',
					admin: false,
					user: admin.user,
					permissions: [
						permission('articles', 'read'),
						{ ...permission('articles', 'update'), validation: { 'count(translations)': { _lte: 1 } } },
						permission('articles_translations', 'read'),
						permission('articles_translations', 'delete'),
					],
				} as any,
			});

			await editor.updateOne(
				1,
				{
					translations: {
						create: [],
						update: [],
						delete: [{ languages_code: 'de', $__meta: { onlyIf: { body: { _eq: 'Deutsch' } } } }],
					},
				},
				{ emitEvents: false }
			);

			expect(await db('articles_translations')).toMatchObject([{ languages_code: 'en' }]);
		});

		it('keeps the permission error of a user who cannot update the item when there are conflicts', async () => {
			const reader = editorService([permission('articles', 'read')]);

			await expect(
				reader.updateOne(
					1,
					{ title: 'Mine', $__meta: { onlyIf: { title: { _eq: 'Changed' } } } },
					{ emitEvents: false }
				)
			).rejects.toBeInstanceOf(ForbiddenException);
		});

		it('checks access to update the item after the conditions', async () => {
			const editor = editorService([
				permission('articles', 'read'),
				permission('articles', 'update', ['*'], { status: { _eq: 'published' } }),
			]);

			await expect(
				editor.updateOne(1, { title: 'Mine', $__meta: { onlyIf: { title: { _eq: 'Title' } } } }, { emitEvents: false })
			).rejects.toThrow(ForbiddenException);

			expect((await db('articles').first()).title).toBe('Title');
		});
	});

	describe('hooks', () => {
		afterEach(() => {
			emitter.offFilter('articles_translations.items.read', hideTranslations);
		});

		function hideTranslations(items: unknown) {
			return (items as Record<string, any>[]).filter((item) => item['id'] !== 10);
		}

		it('reports items that read hooks hide from the user as unavailable', async () => {
			emitter.onFilter('articles_translations.items.read', hideTranslations);

			const update = {
				translations: {
					create: [],
					update: [
						{ id: 10, body: 'English (mine)', $__meta: { onlyIf: { body: { _sha256: sha256Digest('English') } } } },
					],
					delete: [],
				},
			};

			const error = await conflictOf(service().updateOne(1, update));

			expect(error.extensions['conflicts']).toMatchObject([{ key: 10, type: 'unavailable' }]);
			expect((await db('articles_translations').where({ id: 10 }).first()).body).toBe('English');
		});
	});
});

describe('reportConflicts', () => {
	const conflicts: Conflict[] = [{ collection: 'articles', key: 1, action: 'update', type: 'unavailable' }];

	it('throws the conflicts of the mutation that started the tree', () => {
		expect(() => reportConflicts(conflicts, {})).toThrow(ConflictException);
		expect(() => reportConflicts([], {})).not.toThrow();
	});

	it('collects the conflicts of nested mutations', () => {
		const opts = { conflicts: [] as Conflict[] };

		reportConflicts(conflicts, opts);

		expect(opts.conflicts).toEqual(conflicts);
	});
});

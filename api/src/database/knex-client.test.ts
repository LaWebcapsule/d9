import knex from 'knex';
import type { Knex } from 'knex';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { getKnexClient } from './knex-client.js';

let db: Knex;

beforeEach(async () => {
	db = knex({ client: getKnexClient('sqlite3'), connection: { filename: ':memory:' }, useNullAsDefault: true });

	await db.schema.createTable('articles', (table) => {
		table.increments('id');
		table.float('rating');
	});

	await db.schema.createTable('pages_builder', (table) => {
		table.increments('id');
		table.string('item').notNullable();
		table.string('collection');
	});
});

afterEach(async () => {
	await db.destroy();
});

describe('getKnexClient', () => {
	test('returns the name of the other clients', () => {
		expect(getKnexClient('pg')).toBe('pg');
	});
});

describe('sqlite3 client', () => {
	test('stores an integer written to a text column without a decimal part', async () => {
		await db('pages_builder').insert({ item: 41 });
		await db.transaction((trx) => trx('pages_builder').insert({ item: 42 }));
		await db.raw('insert into ?? (??) values (?)', ['pages_builder', 'item', 43]);

		expect(await db('pages_builder').pluck('item')).toEqual(['41', '42', '43']);
	});

	test('joins an a2o item on the cast primary key', async () => {
		const [id] = await db('articles').insert({ rating: 4 });
		await db('pages_builder').insert({ item: id, collection: 'articles' });

		const rows = await db('pages_builder')
			.join('articles', (join) => join.on('pages_builder.item', '=', db.raw('CAST(?? AS CHAR(255))', ['articles.id'])))
			.select('articles.rating');

		expect(rows).toEqual([{ rating: 4 }]);
	});

	test('reads integers back as numbers and keeps the other numbers unchanged', async () => {
		await db('articles').insert([{ rating: 2.5 }, { rating: 2 ** 53 + 2 }]);

		const rows = await db('articles').select('id', 'rating');

		expect(rows).toEqual([
			{ id: 1, rating: 2.5 },
			{ id: 2, rating: 2 ** 53 + 2 },
		]);

		expect(JSON.stringify(rows)).toBe('[{"id":1,"rating":2.5},{"id":2,"rating":9007199254740994}]');
	});

	test('rejects with the driver error when a query with an integer binding fails', async () => {
		await expect(db('pages_builder').insert({ item: null, collection: 1 })).rejects.toMatchObject({
			code: 'SQLITE_CONSTRAINT_NOTNULL',
			message:
				'insert into `pages_builder` (`collection`, `item`) values (1, NULL) - NOT NULL constraint failed: pages_builder.item',
		});
	});
});

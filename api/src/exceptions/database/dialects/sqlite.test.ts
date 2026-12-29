import knex from 'knex';
import type { Knex } from 'knex';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { getKnexClient } from '../../../database/knex-client.js';
import { ContainsNullValuesException } from '../contains-null-values.js';
import { InvalidForeignKeyException } from '../invalid-foreign-key.js';
import { NotNullViolationException } from '../not-null-violation.js';
import { RecordNotUniqueException } from '../record-not-unique.js';
import { extractError } from './sqlite.js';
import type { SQLiteError } from './types.js';

let db: Knex;

function driverError(query: Promise<unknown>) {
	return query.then(
		() => {
			throw new Error('The query was expected to fail');
		},
		(error: SQLiteError) => error
	);
}

beforeEach(async () => {
	db = knex({ client: getKnexClient('sqlite3'), connection: { filename: ':memory:' }, useNullAsDefault: true });

	await db.raw('PRAGMA foreign_keys = ON');

	await db.schema.createTable('authors', (table) => {
		table.increments('id');
		table.string('email').notNullable().unique();
	});

	await db.schema.createTable('articles', (table) => {
		table.increments('id');
		table.integer('author').references('id').inTable('authors');
		table.string('title');
	});

	await db('authors').insert({ id: 1, email: 'ada@example.com' });
});

afterEach(async () => {
	await db.destroy();
});

describe('extractError', () => {
	test('maps a NOT NULL violation', async () => {
		const error = extractError(await driverError(db('authors').insert({ email: null })));

		expect(error).toBeInstanceOf(NotNullViolationException);
		expect(error).toMatchObject({ extensions: { collection: 'authors', field: 'email' } });
	});

	test('maps a NOT NULL violation while altering a column with null values', async () => {
		await db('articles').insert({ title: null });

		const error = extractError(
			await driverError(db.schema.alterTable('articles', (table) => table.string('title').notNullable().alter()))
		);

		expect(error).toBeInstanceOf(ContainsNullValuesException);
	});

	test('maps a UNIQUE violation', async () => {
		const error = extractError(await driverError(db('authors').insert({ email: 'ada@example.com' })));

		expect(error).toBeInstanceOf(RecordNotUniqueException);
		expect(error).toMatchObject({ extensions: { collection: 'authors', field: 'email' } });
	});

	test('maps a PRIMARY KEY violation', async () => {
		const error = extractError(await driverError(db('authors').insert({ id: 1, email: 'grace@example.com' })));

		expect(error).toBeInstanceOf(RecordNotUniqueException);
		expect(error).toMatchObject({ extensions: { collection: 'authors', field: 'id' } });
	});

	test('maps a FOREIGN KEY violation', async () => {
		const error = extractError(await driverError(db('articles').insert({ author: 2 })));

		expect(error).toBeInstanceOf(InvalidForeignKeyException);
	});

	test('returns other errors unchanged', async () => {
		const driver = await driverError(db.raw('select * from missing'));

		expect(extractError(driver)).toBe(driver);
	});
});

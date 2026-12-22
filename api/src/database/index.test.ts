import { afterAll, describe, expect, test, vi } from 'vitest';
import getDatabase, { getDatabaseClient, getSchemaInspector } from './index.js';

vi.mock('../env.js', () => {
	const env = { DB_CLIENT: 'sqlite3', DB_FILENAME: ':memory:' };

	return { default: env, getEnv: () => env };
});

vi.mock('../logger.js');

// The build resolves `knex.default` through Node's CommonJS interop, which vitest doesn't reproduce
vi.mock('knex', async (importOriginal) => {
	const { default: knex } = await importOriginal<typeof import('knex')>();

	return { default: { default: knex } };
});

afterAll(async () => {
	await getDatabase().destroy();
});

describe('sqlite3', () => {
	test('is reported as the sqlite client', () => {
		expect(getDatabaseClient()).toBe('sqlite');
	});

	test('enables foreign keys on the connection', async () => {
		expect(await getDatabase().raw('PRAGMA foreign_keys')).toEqual([{ foreign_keys: 1 }]);
	});

	test('waits 1 s for a lock, as node-sqlite3 did, instead of 5 s', async () => {
		expect(await getDatabase().raw('PRAGMA busy_timeout')).toEqual([{ timeout: 1000 }]);
	});

	test('reads the schema of a table with an autoincrement primary key', async () => {
		await getDatabase().schema.createTable('articles', (table) => {
			table.increments('id');
			table.string('title');
		});

		const inspector = getSchemaInspector();

		expect((await inspector.overview())['articles']).toMatchObject({
			primary: 'id',
			columns: { id: { default_value: 'AUTO_INCREMENT' } },
		});

		expect(await inspector.columnInfo('articles', 'id')).toMatchObject({ has_auto_increment: true });
	});
});

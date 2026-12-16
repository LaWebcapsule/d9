import { afterAll, describe, expect, test, vi } from 'vitest';
import env from '../env.js';
import logger from '../logger.js';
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
	test('refuses a file: URI, which would open another file', () => {
		const exit = vi.spyOn(process, 'exit').mockImplementation(() => {
			throw new Error('process.exit');
		});

		env['DB_FILENAME'] = 'file:data.db?mode=ro';

		expect(() => getDatabase()).toThrow('process.exit');
		expect(exit).toHaveBeenCalledWith(1);

		env['DB_FILENAME'] = ':memory:';
		exit.mockRestore();
	});

	test.each([[['OPEN_NOTREAL']], ['OPEN_URI']])('refuses DB_FLAGS=%j, as knex did with node-sqlite3', (flags) => {
		const exit = vi.spyOn(process, 'exit').mockImplementation(() => {
			throw new Error('process.exit');
		});

		env['DB_FLAGS'] = flags;

		expect(() => getDatabase()).toThrow('process.exit');
		expect(exit).toHaveBeenCalledWith(1);

		delete env['DB_FLAGS'];
		exit.mockRestore();
	});

	test('starts with DB_FLAGS, which better-sqlite3 has no equivalent for', () => {
		env['DB_FLAGS'] = ['OPEN_READWRITE', 'OPEN_CREATE'];

		getDatabase();

		expect(logger.warn).toHaveBeenCalledWith(`"DB_FLAGS" is ignored with "sqlite3".`);

		delete env['DB_FLAGS'];
	});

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

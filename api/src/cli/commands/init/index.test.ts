import { execa } from 'execa';
import inquirer from 'inquirer';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import createDBConnection from '../../utils/create-db-connection.js';
import init from './index.js';

vi.mock('execa');
vi.mock('inquirer');
vi.mock('../../utils/create-env/index.js');

// The build resolves `knex.default` through Node's CommonJS interop, which vitest doesn't reproduce
vi.mock('knex', async (importOriginal) => {
	const { default: knex } = await importOriginal<typeof import('knex')>();

	return { default: { default: knex } };
});

test('installs better-sqlite3 and seeds a SQLite database', async () => {
	const dir = await mkdtemp(join(tmpdir(), 'd9-init-'));
	const filename = join(dir, 'data.db');

	vi.mocked(inquirer.prompt)
		.mockResolvedValueOnce({ client: 'SQLite' })
		.mockResolvedValueOnce({ filename })
		.mockResolvedValueOnce({ email: 'admin@example.com', password: 'd9-password' });

	vi.spyOn(process.stdout, 'write').mockReturnValue(true);

	vi.spyOn(process, 'exit').mockImplementation(() => {
		throw new Error('process.exit');
	});

	await expect(init()).rejects.toThrow('process.exit');

	expect(execa).toHaveBeenCalledWith('npm', ['install', 'better-sqlite3', '--production']);
	expect(process.exit).toHaveBeenCalledWith(0);

	const db = createDBConnection('sqlite3', { filename });

	expect(await db('directus_users').pluck('email')).toEqual(['admin@example.com']);

	await db.destroy();
	await rm(dir, { recursive: true });
});

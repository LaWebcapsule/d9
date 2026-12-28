import type { FieldOverview, Relation, SchemaOverview } from '@wbce-d9/types';
import knex, { type Knex } from 'knex';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import getASTFromQuery from '../utils/get-ast-from-query.js';
import { sanitizeQuery } from '../utils/sanitize-query.js';
import { getKnexClient } from './knex-client.js';
import runAST from './run-ast.js';

function field(name: string, special: string[] = [], type: FieldOverview['type'] = 'string'): FieldOverview {
	return {
		field: name,
		defaultValue: null,
		nullable: true,
		generated: false,
		type,
		dbType: type === 'alias' ? null : 'varchar',
		precision: null,
		scale: null,
		special,
		note: null,
		validation: null,
		alias: type === 'alias',
	};
}

function collection(name: string, fields: FieldOverview[]) {
	return {
		collection: name,
		primary: 'id',
		singleton: false,
		sortField: null,
		note: null,
		accountability: null,
		fields: Object.fromEntries(fields.map((field) => [field.field, field])),
	};
}

const roleRelation: Relation = {
	collection: 'directus_users',
	field: 'role',
	related_collection: 'directus_roles',
	schema: null,
	meta: {
		id: 1,
		many_collection: 'directus_users',
		many_field: 'role',
		one_collection: 'directus_roles',
		one_field: 'users',
		one_collection_field: null,
		one_allowed_collections: null,
		one_deselect_action: 'nullify',
		junction_field: null,
		sort_field: null,
	},
};

const itemRelation: Relation = {
	collection: 'notes',
	field: 'item',
	related_collection: null,
	schema: null,
	meta: {
		id: 2,
		many_collection: 'notes',
		many_field: 'item',
		one_collection: null,
		one_field: null,
		one_collection_field: 'collection',
		one_allowed_collections: ['directus_users'],
		one_deselect_action: 'nullify',
		junction_field: null,
		sort_field: null,
	},
};

const schema: SchemaOverview = {
	collections: {
		directus_users: collection('directus_users', [
			field('id'),
			field('password', ['hash', 'conceal']),
			field('role', ['m2o']),
		]),
		directus_roles: collection('directus_roles', [field('id'), field('users', ['o2m'], 'alias')]),
		notes: collection('notes', [field('id'), field('collection'), field('item')]),
	},
	relations: [roleRelation, itemRelation],
};

let db: Knex;

beforeAll(async () => {
	db = knex({ client: getKnexClient('sqlite3'), connection: { filename: ':memory:' }, useNullAsDefault: true });

	await db.schema.createTable('directus_roles', (table) => {
		table.string('id').primary();
	});

	await db.schema.createTable('directus_users', (table) => {
		table.string('id').primary();
		table.string('password');
		table.string('role');
	});

	await db.schema.createTable('notes', (table) => {
		table.string('id').primary();
		table.string('collection');
		table.string('item');
	});

	await db('directus_roles').insert({ id: 'role-1' });

	await db('directus_users').insert({
		id: 'user-1',
		password: 'RAW-HASH',
		role: 'role-1',
	});

	await db('notes').insert({ id: 'note-1', collection: 'directus_users', item: 'user-1' });
});

afterAll(async () => {
	await db.destroy();
});

async function read(rawQuery: Record<string, any>, collection = 'directus_users') {
	const ast = await getASTFromQuery(collection, sanitizeQuery(rawQuery), schema);
	return await runAST(ast, schema, { knex: db });
}

describe('concealed fields read through an alias (GHSA-x5h9-gjch-p4pc)', () => {
	test('are masked when a relation has its own aliases in deep', async () => {
		const items = await read({
			fields: 'secret,role.id',
			alias: { secret: 'password' },
			deep: { role: { _alias: { x: 'id' } } },
		});

		expect(items).toEqual([{ secret: '**********', role: { id: 'role-1' } }]);
	});

	test('are masked when a related level reads a field through an alias of the root', async () => {
		const items = await read({ fields: 'id,role.users.x', alias: { x: 'password' } });

		expect(JSON.stringify(items)).not.toContain('RAW-HASH');
	});

	test('are returned under their alias and masked in an any-to-one collection', async () => {
		const items = await read(
			{
				fields: 'item:directus_users.i,item:directus_users.s',
				deep: { 'item:directus_users': { _alias: { i: 'id', s: 'password' } } },
			},
			'notes'
		);

		expect(items).toEqual([{ item: { i: 'user-1', s: '**********' } }]);
	});
});

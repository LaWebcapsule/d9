import type { FieldOverview, Relation, SchemaOverview } from '@wbce-d9/types';
import { describe, expect, test } from 'vitest';
import getASTFromQuery from './get-ast-from-query.js';
import { sanitizeQuery } from './sanitize-query.js';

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

function relation(
	collection: string,
	field: string,
	related_collection: string | null,
	meta: Partial<NonNullable<Relation['meta']>> = {}
): Relation {
	return {
		collection,
		field,
		related_collection,
		schema: null,
		meta: {
			id: 1,
			many_collection: collection,
			many_field: field,
			one_collection: related_collection,
			one_field: null,
			one_collection_field: null,
			one_allowed_collections: null,
			one_deselect_action: 'nullify',
			junction_field: null,
			sort_field: null,
			...meta,
		},
	};
}

const schema: SchemaOverview = {
	collections: {
		directus_users: collection('directus_users', [
			field('id'),
			field('password', ['hash', 'conceal']),
			field('role', ['m2o']),
			field('avatar', ['m2o']),
		]),
		directus_roles: collection('directus_roles', [field('id'), field('users', ['o2m'], 'alias')]),
		directus_files: collection('directus_files', [field('id')]),
		notes: collection('notes', [field('id'), field('item'), field('collection')]),
	},
	relations: [
		relation('directus_users', 'role', 'directus_roles', { one_field: 'users' }),
		relation('directus_users', 'avatar', 'directus_files'),
		relation('notes', 'item', null, {
			one_collection_field: 'collection',
			one_allowed_collections: ['directus_users', 'directus_roles'],
		}),
	],
};

async function getAST(collection: string, rawQuery: Record<string, any>) {
	return await getASTFromQuery(collection, sanitizeQuery(rawQuery), schema);
}

describe('aliases only apply to their own level', () => {
	test('the aliases of a relation in deep do not apply to a sibling relation', async () => {
		const ast = await getAST('directus_users', {
			fields: 'avatar.id,r.id',
			alias: { r: 'role' },
			deep: { avatar: { _alias: { y: 'id' } } },
		});

		expect(ast.children).toContainEqual(expect.objectContaining({ fieldKey: 'r', name: 'directus_roles' }));
	});

	test('the aliases of an a2o collection in deep apply to the fields of that collection only', async () => {
		const ast = await getAST('notes', {
			fields: 's,item:directus_users.x,item:directus_roles.x',
			alias: { s: 'id' },
			deep: { 'item:directus_users': { _alias: { x: 'password' } } },
		});

		expect(ast.query.alias).toEqual({ s: 'id' });

		expect(ast.children).toContainEqual(
			expect.objectContaining({
				fieldKey: 'item',
				children: {
					directus_users: [{ type: 'field', name: 'password', fieldKey: 'x' }],
					directus_roles: [{ type: 'field', name: 'x', fieldKey: 'x' }],
				},
			})
		);
	});

	test('a field named like an Object.prototype property is not taken for an alias', async () => {
		const ast = await getAST('directus_users', { fields: 'constructor,s', alias: { s: 'id' } });

		expect(ast.children).toContainEqual({ type: 'field', name: 'constructor', fieldKey: 'constructor' });
	});
});

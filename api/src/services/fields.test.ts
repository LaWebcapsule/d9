import type { Field, SchemaOverview } from '@wbce-d9/types';
import knex from 'knex';
import type { Knex } from 'knex';
import { describe, expect, it, vi } from 'vitest';
import { GeometryHelperPostgres } from '../database/helpers/geometry/dialects/postgres.js';
import { GeometryHelperSQLite } from '../database/helpers/geometry/dialects/sqlite.js';
import { InvalidPayloadException } from '../exceptions/index.js';
import { FieldsService } from './fields.js';

vi.mock('../cache.js', () => ({ getCache: vi.fn().mockReturnValue({ cache: null, systemCache: null }) }));

const injectedType = 'geometry.Point, 4326); SELECT pg_sleep(5); CREATE TABLE x (y geometry(Point';

function field(type: string) {
	return { collection: 'places', field: 'location', type, schema: null, meta: null } as unknown as Field;
}

function createTableSql(db: Knex, callback: (table: Knex.CreateTableBuilder) => void) {
	return db.schema.createTable('places', callback).toString();
}

describe('Services / FieldsService', () => {
	describe('addColumnToTable', () => {
		const db = knex({ client: 'pg' });
		const service = new FieldsService({ knex: db, schema: { collections: {}, relations: [] } as SchemaOverview });

		it.each(['geometry', 'geometry.Point', 'geometry.MultiPolygon'])('creates a "%s" column', (type) => {
			const sql = createTableSql(db, (table) => service.addColumnToTable(table, field(type)));

			expect(sql).toContain(`geometry(${type.split('.')[1] ?? 'geometry'}, 4326)`);
		});

		it.each([injectedType, 'geometry.Circle', 'geometryfoo'])('refuses type "%s"', (type) => {
			expect(() => createTableSql(db, (table) => service.addColumnToTable(table, field(type)))).toThrow(
				InvalidPayloadException
			);
		});
	});
});

describe('Database / GeometryHelper', () => {
	it.each([
		['postgres', GeometryHelperPostgres, 'pg'],
		['sqlite', GeometryHelperSQLite, 'better-sqlite3'],
	] as const)('%s only writes known geometry subtypes into the column type', (_, Helper, client) => {
		const db = knex({ client, useNullAsDefault: true });
		const helper = new Helper(db);

		expect(createTableSql(db, (table) => helper.createColumn(table, field('geometry.Polygon')))).toContain('Polygon');

		expect(() => createTableSql(db, (table) => helper.createColumn(table, field(injectedType)))).toThrow(
			InvalidPayloadException
		);
	});
});

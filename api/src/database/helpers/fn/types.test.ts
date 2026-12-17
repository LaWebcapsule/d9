import knex from 'knex';
import { describe, expect, test, vi } from 'vitest';
import { userSchema } from '../../../__utils__/schemas.js';
import { getFunctions } from '../index.js';

vi.mock('../../index.js', () => ({ getDatabaseClient: vi.fn().mockReturnValue('postgres') }));

describe('FnHelper relational count', () => {
	const fn = getFunctions(knex({ client: 'pg' }), userSchema);

	test('counts the related rows when the filter does not cross a to-many relation', () => {
		const sql = fn
			.count('authors', 'items', {
				type: 'alias',
				query: { filter: { title: { _contains: 'a' } } },
				originalCollectionName: undefined,
			})
			.toQuery();

		expect(sql).toContain('select count(*) from "posts"');
		expect(sql).not.toContain('distinct');
	});

	test('counts distinct related items when the filter crosses a to-many relation', () => {
		const sql = fn
			.count('authors', 'items', {
				type: 'alias',
				query: { filter: { uploaded_by: { items: { title: { _contains: 'a' } } } } },
				originalCollectionName: undefined,
			})
			.toQuery();

		expect(sql).toContain('select count(distinct "posts"."id") from "posts"');
	});

	test('qualifies the relation column when the filter joins the related collection again', () => {
		const sql = fn
			.count('authors', 'items', {
				type: 'alias',
				query: { filter: { uploaded_by: { items: { title: { _contains: 'a' } } } } },
				originalCollectionName: undefined,
			})
			.toQuery();

		expect(sql).toContain('where "posts"."uploaded_by" = "authors"."id"');
	});
});

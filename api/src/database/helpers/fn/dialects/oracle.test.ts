import knex from 'knex';
import { describe, expect, test, vi } from 'vitest';
import { userSchema } from '../../../../__utils__/schemas.js';
import { getFunctions } from '../../index.js';

vi.mock('../../../index.js', () => ({ getDatabaseClient: vi.fn().mockReturnValue('oracle') }));

describe('FnHelperOracle', () => {
	const fn = getFunctions(knex({ client: 'oracledb' }), userSchema);

	// "IYYY" is the ISO week-numbering year: 2026 for 2025-12-29, 2020 for 2021-01-01
	test('year uses the calendar year', () => {
		const sql = fn
			.year('posts', 'created_at', { type: 'dateTime', query: undefined, originalCollectionName: undefined })
			.toQuery();

		expect(sql).toBe(`TO_CHAR("posts"."created_at", 'YYYY')`);
	});
});

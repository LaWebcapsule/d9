import type { Accountability, SchemaOverview } from '@wbce-d9/types';
import type { Knex } from 'knex';
import knex from 'knex';
import { createTracker, MockClient, Tracker } from 'knex-mock-client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '../exceptions/index.js';
import { FlowsService } from './flows.js';

vi.mock('../../src/database/index', () => {
	return { __esModule: true, default: vi.fn(), getDatabaseClient: vi.fn().mockReturnValue('postgres') };
});

vi.mock('../flows.js', () => ({
	getFlowManager: () => ({ reload: vi.fn() }),
}));

const testSchema = {
	collections: {
		directus_flows: {
			collection: 'directus_flows',
			primary: 'id',
			singleton: false,
			sortField: null,
			note: null,
			accountability: null,
			fields: {
				id: {
					field: 'id',
					defaultValue: null,
					nullable: false,
					generated: false,
					type: 'uuid',
					dbType: 'uuid',
					precision: null,
					scale: null,
					special: [],
					note: null,
					validation: null,
					alias: false,
				},
			},
		},
	},
	relations: [],
} as SchemaOverview;

const flowId = 'c648d135-178d-4e84-8074-39bc97d1fd38';

const publicAccountability: Accountability = { role: null, admin: false, app: false, permissions: [] };
const adminAccountability: Accountability = { role: 'admin', admin: true, app: true };

describe('Services / Flows', () => {
	let db: Knex;
	let tracker: Tracker;

	beforeAll(() => {
		db = knex.default({ client: MockClient });
		tracker = createTracker(db);
	});

	beforeEach(() => {
		tracker.on.update('directus_operations').response(1);
		tracker.on.delete('directus_flows').response(1);
	});

	afterEach(() => {
		tracker.reset();
	});

	describe('deleteMany', () => {
		it('leaves the operations untouched when the delete is refused', async () => {
			const service = new FlowsService({ knex: db, schema: testSchema, accountability: publicAccountability });

			await expect(service.deleteMany([flowId])).rejects.toBeInstanceOf(ForbiddenException);

			expect(tracker.history.all.every((q) => q.method === 'select')).toBe(true);
		});

		it('detaches the operations and deletes the flow in one committed transaction', async () => {
			const service = new FlowsService({ knex: db, schema: testSchema, accountability: adminAccountability });

			await expect(service.deleteMany([flowId])).resolves.toEqual([flowId]);

			const transaction = tracker.history.transactions.find((trx) =>
				trx.queries.some((q) => q.sql.startsWith('update "directus_operations"'))
			);

			expect(transaction?.state).toBe('committed');
			expect(transaction?.queries.some((q) => q.sql.startsWith('delete from "directus_flows"'))).toBe(true);
		});
	});
});

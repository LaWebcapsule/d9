import type { Accountability, Permission, SchemaOverview } from '@wbce-d9/types';
import knex from 'knex';
import { MockClient } from 'knex-mock-client';
import { describe, expect, it, vi } from 'vitest';
import { AuthorizationService } from './authorization.js';

vi.mock('../database/helpers/index.js', () => ({ getHelpers: vi.fn(() => ({})) }));

describe('Services / Authorization', () => {
	describe('validatePayload', () => {
		it('does not change the permission it takes from the accountability', async () => {
			const schema = {
				collections: {
					articles: {
						collection: 'articles',
						primary: 'id',
						singleton: false,
						note: null,
						sortField: null,
						accountability: 'all',
						fields: {
							id: {
								field: 'id',
								defaultValue: null,
								nullable: false,
								generated: true,
								type: 'integer',
								dbType: 'integer',
								precision: null,
								scale: null,
								special: [],
								note: null,
								validation: null,
								alias: false,
							},
							title: {
								field: 'title',
								defaultValue: null,
								nullable: false,
								generated: false,
								type: 'string',
								dbType: 'varchar',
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

			const permission: Permission = {
				role: null,
				collection: 'articles',
				action: 'create',
				permissions: {},
				validation: null,
				presets: null,
				fields: ['*'],
			};

			const expected = structuredClone(permission);

			const accountability = { role: null, admin: false, permissions: [permission] } as Accountability;

			const service = new AuthorizationService({
				knex: knex.default({ client: MockClient }),
				schema,
				accountability,
			});

			await service.validatePayload('create', 'articles', { title: 'Hello' });
			await service.validatePayload('create', 'articles', { title: 'Hello again' });

			expect(accountability.permissions?.[0]).toBe(permission);
			expect(permission).toEqual(expected);
		});
	});
});

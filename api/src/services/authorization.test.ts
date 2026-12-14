import type { Accountability, Permission, SchemaOverview } from '@wbce-d9/types';
import knex from 'knex';
import { MockClient } from 'knex-mock-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthorizationService } from './authorization.js';
import { ItemsService } from './items.js';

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

		describe('count() on an O2M field', () => {
			afterEach(() => {
				vi.restoreAllMocks();
			});

			const field = (name: string, type: string, special: string[] = []) => ({
				field: name,
				defaultValue: null,
				nullable: true,
				generated: name === 'id',
				type,
				dbType: type === 'alias' ? null : type,
				precision: null,
				scale: null,
				special,
				note: null,
				validation: null,
				alias: type === 'alias',
			});

			const collection = (name: string, fields: Record<string, ReturnType<typeof field>>) => ({
				collection: name,
				primary: 'id',
				singleton: false,
				note: null,
				sortField: null,
				accountability: 'all',
				fields: { id: field('id', 'integer'), ...fields },
			});

			const schema = {
				collections: {
					authors: collection('authors', { books: field('books', 'alias', ['o2m']) }),
					books: collection('books', { author: field('author', 'integer') }),
				},
				relations: [
					{
						collection: 'books',
						field: 'author',
						related_collection: 'authors',
						schema: null,
						meta: { one_field: 'books' },
					},
				],
			} as unknown as SchemaOverview;

			const validate = (payload: Record<string, any>) => {
				const permission: Permission = {
					role: null,
					collection: 'authors',
					action: 'update',
					permissions: {},
					validation: { 'count(books)': { _lte: 3 } },
					presets: null,
					fields: ['*'],
				};

				vi.spyOn(ItemsService.prototype, 'readMany').mockResolvedValue([{ id: 3, books: [101, 102, 103, 104] }]);

				const service = new AuthorizationService({
					knex: knex.default({ client: MockClient }),
					schema,
					accountability: { role: null, admin: false, permissions: [permission] } as Accountability,
				});

				return service.validatePayload('update', 'authors', payload, [3]);
			};

			it('accepts a delete whose keys are strings while the stored keys are numbers', async () => {
				await expect(validate({ books: { create: [], update: [], delete: ['101'] } })).resolves.toBeDefined();
			});

			it('still refuses when nothing is deleted', async () => {
				await expect(validate({ books: { create: [{}], update: [], delete: [] } })).rejects.toBeDefined();
			});
		});
	});
});

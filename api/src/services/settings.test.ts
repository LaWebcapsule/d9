import type { SchemaOverview } from '@wbce-d9/types';
import type { Knex } from 'knex';
import knex from 'knex';
import { MockClient } from 'knex-mock-client';
import type { MockInstance } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InvalidPayloadException } from '../exceptions/index.js';
import { ItemsService } from './items.js';
import { SettingsService } from './settings.js';

vi.mock('../../src/database/index', () => {
	return { __esModule: true, default: vi.fn(), getDatabaseClient: vi.fn().mockReturnValue('postgres') };
});

const schema = { collections: {}, relations: [] } as unknown as SchemaOverview;

describe('Services / SettingsService', () => {
	let service: SettingsService;
	let superCreateOne: MockInstance;
	let superUpdateMany: MockInstance;

	beforeEach(() => {
		const db = vi.mocked(knex.default({ client: MockClient })) as unknown as Knex;
		service = new SettingsService({ knex: db, schema });
		superCreateOne = vi.spyOn(ItemsService.prototype, 'createOne').mockResolvedValue(1);
		superUpdateMany = vi.spyOn(ItemsService.prototype, 'updateMany').mockResolvedValue([1]);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it.each(['#6644FF', '#64f', '#6644ff80', null])('accepts project_color %s', async (project_color) => {
		await service.updateMany([1], { project_color });
		await service.createOne({ project_color });

		expect(superUpdateMany.mock.lastCall![2].preMutationException).toBeUndefined();
		expect(superCreateOne.mock.lastCall![1].preMutationException).toBeUndefined();
	});

	it('leaves payloads without project_color alone', async () => {
		await service.updateMany([1], { project_name: 'd9' });

		expect(superUpdateMany.mock.lastCall![2].preMutationException).toBeUndefined();
	});

	it.each(['red;}</style><img src=x onerror=alert(1)>', 'red', 'rgb(0,0,0)', '#12345', 42])(
		'rejects project_color %s after the permission check',
		async (project_color) => {
			await service.updateMany([1], { project_color });
			await service.createOne({ project_color });

			expect(superUpdateMany.mock.lastCall![2].preMutationException).toBeInstanceOf(InvalidPayloadException);
			expect(superCreateOne.mock.lastCall![1].preMutationException).toBeInstanceOf(InvalidPayloadException);
		}
	);
});

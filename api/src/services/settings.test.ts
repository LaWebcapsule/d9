import type { Accountability, Filter, SchemaOverview } from '@wbce-d9/types';
import knex from 'knex';
import { MockClient, createTracker } from 'knex-mock-client';
import { describe, expect, it, vi } from 'vitest';
import { systemFieldRows } from '../database/system-data/fields/index.js';
import { FailedValidationException } from '@wbce-d9/exceptions';
import { AuthorizationService } from './authorization.js';
import { SettingsService } from './settings.js';

vi.mock('../database/index.js', () => ({ default: vi.fn(), getDatabaseClient: vi.fn().mockReturnValue('postgres') }));

const field = (name: string, validation: Filter | null = null) => ({
	field: name,
	defaultValue: null,
	nullable: true,
	generated: false,
	type: 'string' as const,
	dbType: 'varchar',
	precision: null,
	scale: null,
	special: [],
	note: null,
	validation,
	alias: false,
});

// The validation of project_color comes from the system field definitions, as get-schema reads it
const projectColorValidation = systemFieldRows.find(
	(row) => row.collection === 'directus_settings' && row.field === 'project_color'
)!.validation;

const schema = {
	collections: {
		directus_settings: {
			collection: 'directus_settings',
			primary: 'id',
			singleton: true,
			note: null,
			sortField: null,
			accountability: 'all',
			fields: {
				id: { ...field('id'), type: 'integer', dbType: 'integer', nullable: false, generated: true },
				project_name: field('project_name'),
				project_color: field('project_color', projectColorValidation),
			},
		},
	},
	relations: [],
} as SchemaOverview;

const accountability = { role: null, user: null, admin: true, app: true } as Accountability;

describe('Services / Settings / project_color validation', () => {
	it.each(['#6644FF', '#64f', '#6644ff80', null])('accepts %s from an admin', async (project_color) => {
		const service = new AuthorizationService({ knex: knex.default({ client: MockClient }), schema, accountability });

		await expect(service.validatePayload('update', 'directus_settings', { project_color }, [1])).resolves.toEqual({
			project_color,
		});
	});

	it('accepts a payload without project_color', async () => {
		const service = new AuthorizationService({ knex: knex.default({ client: MockClient }), schema, accountability });

		await expect(
			service.validatePayload('update', 'directus_settings', { project_name: 'd9' }, [1])
		).resolves.toBeDefined();
	});

	it.each(['red;}</style><img src=x onerror=alert(1)>', 'red', 'rgb(0,0,0)', '#12345', '', 42])(
		'rejects %s when an admin updates the settings',
		async (project_color) => {
			const db = knex.default({ client: MockClient });
			const tracker = createTracker(db);
			tracker.on.select('directus_settings').response({ id: 1 });

			const service = new SettingsService({ knex: db, schema, accountability });

			const error = await service.upsertSingleton({ project_color }).catch((err) => err);

			// Both branches of the _or are reported: "null" and "regex"
			expect(error).toHaveLength(2);

			for (const err of error) {
				expect(err).toBeInstanceOf(FailedValidationException);
				expect(err.extensions.field).toBe('project_color');
			}

			expect(tracker.history.update).toHaveLength(0);
		}
	);
});

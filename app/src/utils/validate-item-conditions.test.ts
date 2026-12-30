import { beforeEach, expect, test } from 'vitest';

import { validateItemConditions } from '@/utils/validate-item-conditions';
import { DeepPartial, Field } from '@wbce-d9/types';
import { createTestingPinia } from '@pinia/testing';
import { setActivePinia } from 'pinia';

const fields: DeepPartial<Field>[] = [
	{
		field: 'id',
		collection: 'users',
		type: 'integer',
		name: 'ID',
		meta: {
			required: true,
		},
		schema: null,
	},
	{
		field: 'name',
		collection: 'users',
		type: 'string',
		name: 'Name',
		meta: {
			required: true,
		},
		schema: null,
	},
	{
		field: 'email',
		collection: 'users',
		type: 'string',
		name: 'Email',
		schema: null,
	},
	{
		field: 'role',
		collection: 'users',
		type: 'integer',
		name: 'Role',
		meta: {
			required: true,
		},
		schema: null,
	},
];

beforeEach(() => {
	setActivePinia(
		createTestingPinia({
			createSpy: () => (_collection, field) => {
				if (field === 'role') {
					return [{ some: 'relation' }];
				}

				return [];
			},
		})
	);
});

test('Required fields', () => {
	let result = validateItemConditions(
		{
			id: 1,
			name: 'test',
			email: 'test@test.com',
			role: [1, 2],
		},
		fields as Field[],
		true
	);

	expect(result.length).toEqual(0);

	result = validateItemConditions(
		{
			id: 1,
			name: 'test',
			email: 'test@test.com',
			role: [],
		},
		fields as Field[],
		true
	);

	expect(result.length).toEqual(1);
});

test('should compare the key of a selected item in conditions', () => {
	const fieldsWithCondition = [
		{
			field: 'region',
			collection: 'addresses',
			type: 'string',
			name: 'Region',
			meta: { conditions: [{ name: 'France', rule: { _and: [{ country: { _eq: 1 } }] }, required: true }] },
			schema: null,
		},
	] as unknown as Field[];

	const country = { id: 1, $__meta: { onlyIf: {} } };

	expect(validateItemConditions({ country, region: null }, fieldsWithCondition, false)).toHaveLength(1);

	expect(validateItemConditions({ country: { ...country, id: 2 }, region: null }, fieldsWithCondition, false)).toEqual(
		[]
	);
});

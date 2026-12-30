import api from '@/api';
import { useCollection } from '@wbce-d9/composables';
import { AppCollection, Field, Relation } from '@wbce-d9/types';
import { createTestingPinia } from '@pinia/testing';
import { setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { computed, ref } from 'vue';

import { useFieldsStore } from '@/stores/fields';
import { useRelationsStore } from '@/stores/relations';
import { ConflictChoice, EditConflict } from '@/utils/edit-conflicts';
import { unexpectedError } from '@/utils/unexpected-error';
import { sha256Digest } from '@wbce-d9/utils';
import { flushPromises } from '@vue/test-utils';
import { useItem } from './use-item';

vi.mock('@/utils/notify', () => ({
	notify: vi.fn(),
}));

vi.mock('@/api', () => {
	return {
		default: {
			get: vi.fn(),
			post: vi.fn(),
			patch: vi.fn(),
		},
	};
});

vi.mock('@wbce-d9/composables');

vi.mock('@/utils/unexpected-error', () => ({
	unexpectedError: vi.fn(),
}));

beforeEach(() => {
	setActivePinia(
		createTestingPinia({
			createSpy: vi.fn,
			stubActions: false,
		})
	);
});

afterEach(() => {
	vi.clearAllMocks();
});

describe('Save As Copy', () => {
	const apiGetSpy = vi.spyOn(api, 'get');
	const apiPostSpy = vi.spyOn(api, 'post');

	const mockResponse = {
		data: {
			data: { id: 1 },
		},
	};

	const mockCollection = {
		collection: 'test',
		name: 'test',
		meta: {
			archive_field: null,
			singleton: false,
		},
		schema: {},
	} as AppCollection;

	test('should keep manual primary key', async () => {
		apiGetSpy.mockResolvedValue(mockResponse);
		apiPostSpy.mockResolvedValue(mockResponse);

		const mockPrimaryKeyFieldName = 'id';

		const mockPrimaryKeyField = {
			collection: 'test',
			field: mockPrimaryKeyFieldName,
			type: 'string',
			schema: {
				is_primary_key: true,
				is_generated: false,
			},
			meta: {
				collection: 'test',
				field: mockPrimaryKeyFieldName,
				special: null,
				options: null,
				display_options: null,
				note: null,
				validation_message: null,
			},
		} as Field;

		const mockFields = [
			mockPrimaryKeyField,
			{
				collection: 'test',
				field: 'name',
				type: 'string',
				schema: {},
				meta: {
					collection: 'test',
					field: 'name',
					options: null,
					display_options: null,
					note: null,
					validation_message: null,
				},
			},
		] as Field[];

		vi.mocked(useCollection).mockReturnValue({
			info: computed(() => mockCollection),
			primaryKeyField: computed(() => mockPrimaryKeyField),
			fields: computed(() => mockFields),
		} as any);

		const { saveAsCopy } = useItem(ref('test'), ref(1));

		await saveAsCopy();

		expect(apiPostSpy.mock.lastCall![1]).toHaveProperty(mockPrimaryKeyFieldName);
	});

	test('should omit auto incremented primary key', async () => {
		apiGetSpy.mockResolvedValue(mockResponse);
		apiPostSpy.mockResolvedValue(mockResponse);

		const mockPrimaryKeyFieldName = 'id';

		const mockPrimaryKeyField = {
			collection: 'test',
			field: mockPrimaryKeyFieldName,
			type: 'integer',
			schema: {
				has_auto_increment: true,
				is_primary_key: true,
				is_generated: false,
			},
			meta: {
				collection: 'test',
				field: mockPrimaryKeyFieldName,
				options: null,
				display_options: null,
				note: null,
				validation_message: null,
			},
		} as Field;

		const mockFields = [
			mockPrimaryKeyField,
			{
				collection: 'test',
				field: 'name',
				type: 'string',
				schema: {},
				meta: {
					collection: 'test',
					field: 'name',
					options: null,
					display_options: null,
					note: null,
					validation_message: null,
				},
			},
		] as Field[];

		vi.mocked(useCollection).mockReturnValue({
			info: computed(() => mockCollection),
			primaryKeyField: computed(() => mockPrimaryKeyField),
			fields: computed(() => mockFields),
		} as any);

		const { saveAsCopy } = useItem(ref('test'), ref(1));

		await saveAsCopy();

		expect(apiPostSpy.mock.lastCall![1]).not.toHaveProperty(mockPrimaryKeyFieldName);
	});

	test('should omit special uuid primary key', async () => {
		apiGetSpy.mockResolvedValue(mockResponse);
		apiPostSpy.mockResolvedValue(mockResponse);

		const mockPrimaryKeyFieldName = 'id';

		const mockPrimaryKeyField = {
			collection: 'test',
			field: mockPrimaryKeyFieldName,
			type: 'uuid',
			schema: {
				is_primary_key: true,
				has_auto_increment: false,
				is_generated: false,
			},
			meta: {
				collection: 'test',
				field: mockPrimaryKeyFieldName,
				options: null,
				display_options: null,
				note: null,
				special: ['uuid'],
				validation_message: null,
			},
		} as Field;

		const mockFields = [
			mockPrimaryKeyField,
			{
				collection: 'test',
				field: 'name',
				type: 'string',
				schema: {},
				meta: {
					collection: 'test',
					field: 'name',
					options: null,
					display_options: null,
					note: null,
					validation_message: null,
				},
			},
		] as Field[];

		vi.mocked(useCollection).mockReturnValue({
			info: computed(() => mockCollection),
			primaryKeyField: computed(() => mockPrimaryKeyField),
			fields: computed(() => mockFields),
		} as any);

		const { saveAsCopy } = useItem(ref('test'), ref(1));

		await saveAsCopy();

		expect(apiPostSpy.mock.lastCall![1]).not.toHaveProperty(mockPrimaryKeyFieldName);
	});
});

describe('Edit conflicts', () => {
	const primaryKeyField = {
		collection: 'test',
		field: 'id',
		type: 'integer',
		schema: { is_primary_key: true, has_auto_increment: true },
		meta: null,
	} as unknown as Field;

	const fields = [
		primaryKeyField,
		{ collection: 'test', field: 'title', type: 'string', schema: {}, meta: null },
		{ collection: 'test', field: 'status', type: 'string', schema: {}, meta: null },
	] as unknown as Field[];

	const conflict: EditConflict = {
		collection: 'test',
		key: 1,
		action: 'update',
		type: 'changed',
		field: 'title',
		current: 'Theirs',
	};

	/** The same choice for all reported conflicts. The keys are the exposed conflicts, as the conflicts drawer has them. */
	const choose = (conflicts: EditConflict[] | null, choice: ConflictChoice) =>
		new Map((conflicts ?? []).map((conflict) => [conflict, choice] as const));

	const conflictError = {
		response: {
			status: 409,
			data: { errors: [{ message: 'Conflict', extensions: { code: 'CONFLICT', conflicts: [conflict] } }] },
		},
	};

	async function setup(singleton = false, options = { detectConflicts: true }) {
		useFieldsStore().fields = fields;

		vi.mocked(useCollection).mockReturnValue({
			info: computed(() => ({ collection: 'test', meta: { singleton, archive_field: null } })),
			primaryKeyField: computed(() => primaryKeyField),
			fields: computed(() => fields),
		} as any);

		vi.mocked(api.get).mockResolvedValue({ data: { data: { id: 1, title: 'Title', status: 'draft' } } });

		const usable = useItem(ref('test'), ref(singleton ? null : 1), {}, options);
		await flushPromises();
		return usable;
	}

	test('ignores the late response of the item shown before', async () => {
		useFieldsStore().fields = fields;

		vi.mocked(useCollection).mockReturnValue({
			info: computed(() => ({ collection: 'test', meta: { singleton: false, archive_field: null } })),
			primaryKeyField: computed(() => primaryKeyField),
			fields: computed(() => fields),
		} as any);

		let resolveFirst: (value: unknown) => void = () => undefined;

		vi.mocked(api.get)
			.mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
			.mockResolvedValueOnce({ data: { data: { id: 2, title: 'Second', status: 'draft' } } });

		const primaryKey = ref<string | number | null>(1);
		const { item, loading } = useItem(ref('test'), primaryKey, {}, { detectConflicts: true });

		primaryKey.value = 2;
		await flushPromises();

		resolveFirst({ data: { data: { id: 1, title: 'First', status: 'draft' } } });
		await flushPromises();

		expect(item.value?.['title']).toBe('Second');
		expect(loading.value).toBe(false);
	});

	test('sends the hashes of the loaded values of the changed fields', async () => {
		vi.mocked(api.patch).mockResolvedValue({ data: { data: { id: 1, title: 'Mine', status: 'draft' } } });

		const { edits, save } = await setup();

		edits.value = { title: 'Mine' };
		await save();

		expect(api.patch).toHaveBeenCalledWith('/items/test/1', {
			title: 'Mine',
			$__meta: { onlyIf: { title: { _sha256: sha256Digest('Title') } } },
		});
	});

	test('checks that the item still exists when none of its own fields were changed', async () => {
		vi.mocked(api.patch).mockResolvedValue({ data: { data: { id: 1, title: 'Title', status: 'draft' } } });

		const { edits, save } = await setup();

		const translations = { create: [], update: [{ id: 10, body: 'Mine' }], delete: [] };
		edits.value = { translations };
		await save();

		expect(api.patch).toHaveBeenCalledWith('/items/test/1', { translations, $__meta: { onlyIf: {} } });
	});

	test('does not send conditions from pages that do not show conflicts', async () => {
		vi.mocked(api.patch).mockResolvedValue({ data: { data: { id: 1, title: 'Mine', status: 'draft' } } });

		const { edits, save } = await setup(false, { detectConflicts: false });

		edits.value = { title: 'Mine' };
		await save();

		expect(api.patch).toHaveBeenCalledWith('/items/test/1', { title: 'Mine' });
	});

	test('keeps the edits and exposes the conflicts on a 409', async () => {
		vi.mocked(api.patch).mockRejectedValue(conflictError);

		const { edits, save, conflicts } = await setup();

		edits.value = { title: 'Mine' };
		await expect(save()).rejects.toBe(conflictError);

		expect(edits.value).toEqual({ title: 'Mine' });
		expect(conflicts.value).toEqual([conflict]);
		expect(unexpectedError).not.toHaveBeenCalled();
	});

	test('saves again with the chosen versions', async () => {
		vi.mocked(api.patch).mockRejectedValueOnce(conflictError);
		vi.mocked(api.patch).mockResolvedValueOnce({ data: { data: { id: 1, title: 'Mine', status: 'draft' } } });

		const { edits, save, conflicts, resolveConflicts } = await setup();

		edits.value = { title: 'Mine' };
		await save().catch(() => undefined);
		await resolveConflicts(choose(conflicts.value, 'mine'));

		expect(api.patch).toHaveBeenLastCalledWith('/items/test/1', {
			title: 'Mine',
			$__meta: { onlyIf: { title: { _sha256: sha256Digest('Theirs') } } },
		});

		expect(conflicts.value).toBeNull();
		expect(edits.value).toEqual({});
	});

	test('keeps checking against the originally loaded values after a reload', async () => {
		vi.mocked(api.patch).mockResolvedValue({ data: { data: { id: 1, title: 'Mine', status: 'draft' } } });

		const { edits, save, getItem } = await setup();

		edits.value = { title: 'Mine' };

		vi.mocked(api.get).mockResolvedValue({ data: { data: { id: 1, title: 'Changed', status: 'published' } } });
		await getItem();

		edits.value = { title: 'Mine', status: 'archived' };
		await save();

		expect(api.patch).toHaveBeenCalledWith('/items/test/1', {
			title: 'Mine',
			status: 'archived',
			$__meta: {
				onlyIf: { title: { _sha256: sha256Digest('Title') }, status: { _sha256: sha256Digest('published') } },
			},
		});
	});

	test('saves a singleton that does not exist yet without conditions', async () => {
		vi.mocked(api.patch).mockResolvedValue({ data: { data: { id: 1, title: 'Mine', status: 'draft' } } });

		useFieldsStore().fields = fields;

		vi.mocked(useCollection).mockReturnValue({
			info: computed(() => ({ collection: 'test', meta: { singleton: true, archive_field: null } })),
			primaryKeyField: computed(() => primaryKeyField),
			fields: computed(() => fields),
		} as any);

		// The API responds with the default values
		vi.mocked(api.get).mockResolvedValue({ data: { data: { id: null, status: 'draft' } } });

		const { edits, save } = useItem(ref('test'), ref(null), {}, { detectConflicts: true });
		await flushPromises();

		edits.value = { title: 'Mine' };
		await save();

		expect(api.patch).toHaveBeenCalledWith('/items/test', { title: 'Mine' });
	});

	test('resolves the conflicts of a singleton', async () => {
		vi.mocked(api.patch).mockRejectedValueOnce(conflictError);
		vi.mocked(api.patch).mockResolvedValueOnce({ data: { data: { id: 1, title: 'Theirs', status: 'archived' } } });

		const { edits, save, conflicts, resolveConflicts } = await setup(true);

		edits.value = { title: 'Mine', status: 'archived' };
		await save().catch(() => undefined);
		await resolveConflicts(choose(conflicts.value, 'theirs'));

		expect(api.patch).toHaveBeenLastCalledWith('/items/test', {
			status: 'archived',
			$__meta: { onlyIf: { status: { _sha256: sha256Digest('draft') } } },
		});
	});

	test('resolves nested conflicts of a singleton that does not exist yet', async () => {
		const nestedConflict = { ...conflict, collection: 'test_authors', key: 5, field: 'name', current: 'Theirs' };

		vi.mocked(api.patch).mockRejectedValueOnce({
			response: {
				status: 409,
				data: { errors: [{ message: 'Conflict', extensions: { code: 'CONFLICT', conflicts: [nestedConflict] } }] },
			},
		});

		vi.mocked(api.patch).mockResolvedValueOnce({ data: { data: { id: 1, title: 'Mine', status: 'draft' } } });

		useFieldsStore().fields = [
			...fields,
			{ collection: 'test', field: 'author', type: 'integer', schema: {}, meta: null },
			{ collection: 'test_authors', field: 'id', type: 'integer', schema: { is_primary_key: true }, meta: null },
			{ collection: 'test_authors', field: 'name', type: 'string', schema: {}, meta: null },
		] as unknown as Field[];

		useRelationsStore().relations = [
			{ collection: 'test', field: 'author', related_collection: 'test_authors', meta: { one_field: null } },
		] as unknown as Relation[];

		vi.mocked(useCollection).mockReturnValue({
			info: computed(() => ({ collection: 'test', meta: { singleton: true, archive_field: null } })),
			primaryKeyField: computed(() => primaryKeyField),
			fields: computed(() => fields),
		} as any);

		// The API responds with the default values of a singleton that doesn't exist
		vi.mocked(api.get).mockResolvedValue({ data: { data: { id: null, status: 'draft' } } });

		const { edits, save, conflicts, resolveConflicts } = useItem(ref('test'), ref(null), {}, { detectConflicts: true });
		await flushPromises();

		edits.value = {
			title: 'Mine',
			author: { id: 5, name: 'Mine', $__meta: { onlyIf: { name: { _sha256: sha256Digest('Jane') } } } },
		};

		await save().catch(() => undefined);
		await resolveConflicts(choose(conflicts.value, 'mine'));

		// Saved again with my name, now based on theirs
		expect(api.patch).toHaveBeenLastCalledWith('/items/test', {
			title: 'Mine',
			author: { id: 5, name: 'Mine', $__meta: { onlyIf: { name: { _sha256: sha256Digest('Theirs') } } } },
		});
	});

	test('forgets the resolved base of a field when its edits are discarded', async () => {
		vi.mocked(api.patch).mockRejectedValueOnce(conflictError);
		vi.mocked(api.patch).mockRejectedValueOnce(new Error('Network Error'));

		const { edits, save, conflicts, resolveConflicts } = await setup();

		edits.value = { title: 'Mine' };
		await save().catch(() => undefined);

		// Based on their value now, but the retry fails
		await resolveConflicts(choose(conflicts.value, 'mine')).catch(() => undefined);

		// Discarding the edits shows the loaded value again, later edits are based on it
		edits.value = {};
		await flushPromises();

		vi.mocked(api.patch).mockResolvedValueOnce({ data: { data: { id: 1, title: 'Again', status: 'draft' } } });
		edits.value = { title: 'Again' };
		await save();

		expect(api.patch).toHaveBeenLastCalledWith('/items/test/1', {
			title: 'Again',
			$__meta: { onlyIf: { title: { _sha256: sha256Digest('Title') } } },
		});
	});

	test('keeping their version drops the field from the edits and shows their value', async () => {
		vi.mocked(api.patch).mockRejectedValueOnce(conflictError);

		const { edits, item, save, conflicts, resolveConflicts } = await setup();

		edits.value = { title: 'Mine' };
		await save().catch(() => undefined);

		// They changed another field too
		vi.mocked(api.get).mockResolvedValue({ data: { data: { id: 1, title: 'Theirs', status: 'published' } } });

		await resolveConflicts(choose(conflicts.value, 'theirs'));

		// Nothing left to save, the item is loaded again
		expect(api.patch).toHaveBeenCalledTimes(1);
		expect(api.get).toHaveBeenLastCalledWith('/items/test/1', expect.anything());
		expect(edits.value).toEqual({});
		expect(item.value?.['title']).toBe('Theirs');
		expect(item.value?.['status']).toBe('published');
		expect(conflicts.value).toBeNull();

		// Editing the field again is based on their value
		vi.mocked(api.patch).mockResolvedValueOnce({ data: { data: { id: 1, title: 'Again', status: 'draft' } } });
		edits.value = { title: 'Again' };
		await save();

		expect(api.patch).toHaveBeenLastCalledWith('/items/test/1', {
			title: 'Again',
			$__meta: { onlyIf: { title: { _sha256: sha256Digest('Theirs') } } },
		});
	});

	test('does not send base hashes when saving as a copy', async () => {
		vi.mocked(api.post).mockResolvedValue({ data: { data: { id: 2 } } });

		const { edits, saveAsCopy } = await setup();

		edits.value = { title: 'Mine', $__meta: { onlyIf: { title: { _sha256: sha256Digest('Title') } } } };

		await saveAsCopy();

		expect(api.post).toHaveBeenCalledWith('/items/test', { title: 'Mine', status: 'draft' });
	});

	test('stops saving and shows the error when the item to copy cannot be read', async () => {
		const networkError = new Error('Network Error');

		const { edits, saveAsCopy, saving } = await setup();

		vi.mocked(api.get).mockRejectedValue(networkError);
		edits.value = { title: 'Mine' };

		await expect(saveAsCopy()).rejects.toBe(networkError);

		expect(api.post).not.toHaveBeenCalled();
		expect(saving.value).toBe(false);
		expect(unexpectedError).toHaveBeenCalledWith(networkError);
	});
});

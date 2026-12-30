import api from '@/api';
import { useFieldsStore } from '@/stores/fields';
import { useRelationsStore } from '@/stores/relations';
import { usePermissionsStore } from '@/stores/permissions';
import { useUserStore } from '@/stores/user';
import { EditConflict, provideDetectConflicts } from '@/utils/edit-conflicts';
import { createTestingPinia } from '@pinia/testing';
import { flushPromises, mount } from '@vue/test-utils';
import { setActivePinia } from 'pinia';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { createI18n } from 'vue-i18n';
import ConflictsDrawer from './conflicts-drawer.vue';

vi.mock('@/api', () => ({ default: { get: vi.fn().mockResolvedValue({ data: { data: [] } }) } }));

const i18n = createI18n({
	legacy: false,
	missingWarn: false,
	locale: 'en-US',
	messages: { 'en-US': { edit_conflicts: { changed_by: 'Changed by {user} {time}' } } },
});

beforeEach(() => {
	vi.mocked(api.get)
		.mockReset()
		.mockResolvedValue({ data: { data: [] } });
});

function mountDrawer(
	conflict: Record<string, any>,
	edits: Record<string, any>,
	pinia = createTestingPinia({ createSpy: vi.fn, stubActions: false })
) {
	return mount(ConflictsDrawer, {
		props: {
			active: true,
			collection: 'articles',
			primaryKey: 1,
			edits,
			conflicts: [{ collection: 'articles', key: 1, action: 'update', type: 'changed', ...conflict } as EditConflict],
		},
		global: {
			plugins: [i18n, pinia],
			stubs: {
				'v-drawer': { template: '<div><slot name="actions" /><slot /></div>' },
				'v-notice': { template: '<div class="v-notice"><slot /></div>' },
				'v-radio': true,
				'v-button': true,
				'v-icon': true,
			},
			directives: { tooltip: () => undefined },
		},
	});
}

/**
 * A list `field` of articles with the given item of `collection` edited in it
 */
function editInList(collection: string, field: string, key: number) {
	const fields = useFieldsStore().fields;
	const hasListField = fields.some((info) => info.collection === 'articles' && info.field === field);

	useFieldsStore().fields = [
		...fields,
		{ collection, field: 'id', schema: { is_primary_key: true }, meta: null },
		...(hasListField
			? []
			: [{ collection: 'articles', field, type: 'alias', schema: null, meta: { special: ['o2m'] } }]),
	] as any;

	useRelationsStore().relations = [
		{ collection, field: 'article', related_collection: 'articles', meta: { one_field: field, junction_field: null } },
	] as any;

	return { [field]: { create: [], update: [{ id: key, text: 'Mine' }], delete: [] } };
}

test('shows their version and mine like the changes of a revision', () => {
	const wrapper = mountDrawer(
		{ field: 'title', current: 'The quick brown fox jumps over the lazy dog' },
		{ title: 'The quick brown fox jumps over the sleeping dog' }
	);

	const theirs = wrapper.find('.change-line.deleted');
	const mine = wrapper.find('.change-line.added');

	expect(theirs.text()).toBe('The quick brown fox jumps over the lazy dog');
	expect(mine.text()).toBe('The quick brown fox jumps over the sleeping dog');

	expect(theirs.findAll('.changed').map((part) => part.text())).toEqual(['lazy']);
	expect(mine.findAll('.changed').map((part) => part.text())).toEqual(['sleeping']);
});

test('shows values that are not text', () => {
	const wrapper = mountDrawer({ field: 'featured', current: true }, { featured: false });

	expect(wrapper.find('.change-line.deleted').text()).toBe('true');
	expect(wrapper.find('.change-line.added').text()).toBe('false');
});

test('shows a many-to-one field as the related item, without the conditions', async () => {
	const pinia = createTestingPinia({ createSpy: vi.fn, stubActions: false });
	setActivePinia(pinia);

	useFieldsStore().fields = [
		{ collection: 'articles', field: 'id', schema: { is_primary_key: true }, meta: null },
		{ collection: 'articles', field: 'author', schema: {}, meta: { options: { template: '{{name}}' } } },
		{ collection: 'authors', field: 'id', schema: { is_primary_key: true }, meta: null },
		{ collection: 'authors', field: 'name', schema: {}, meta: null },
	] as any;

	useRelationsStore().relations = [
		{ collection: 'articles', field: 'author', related_collection: 'authors', meta: { one_field: null } },
	] as any;

	i18n.global.mergeLocaleMessage('en-US', {
		edit_conflicts: { relinked: 'relinked' },
	});

	vi.mocked(api.get).mockImplementation(async (url: string) => {
		if (url !== '/items/authors') throw new Error('Forbidden');
		return {
			data: {
				data: [
					{ id: 1, name: 'Their author' },
					{ id: 7, name: 'Loaded name' },
				],
			},
		};
	});

	const wrapper = mount(ConflictsDrawer, {
		props: {
			active: true,
			collection: 'articles',
			primaryKey: 1,
			// Changed in the drawer of the related item
			edits: { author: { id: 7, name: 'My name', $__meta: { onlyIf: { name: { _sha256: 'digest' } } } } },
			conflicts: [{ collection: 'articles', key: 1, action: 'update', type: 'changed', field: 'author', current: 1 }],
		},
		global: {
			plugins: [i18n, pinia],
			stubs: {
				'v-drawer': { template: '<div><slot name="actions" /><slot /></div>' },
				'v-notice': { template: '<div class="v-notice"><slot /></div>' },
				'v-radio': true,
				'v-button': true,
				'v-icon': true,
				'render-template': {
					props: { item: Object, template: String },
					template: '<span class="related">{{ template }} {{ item.id }} {{ item.name }}</span>',
				},
			},
			directives: { tooltip: () => undefined },
		},
	});

	await flushPromises();

	expect(wrapper.findAll('.related').map((related) => related.text())).toEqual([
		'{{name}} 1 Their author',
		'{{name}} 7 My name',
	]);

	// Keeping their version also drops the changes made to mine
	expect(wrapper.find('.relinked').text()).toBe('relinked');

	// The key tells the items apart, their templates can look the same
	expect(wrapper.findAll('.related-key').map((key) => key.text())).toEqual(['#1', '#7']);
	expect(wrapper.text()).not.toContain('$__meta');
});

test.each([
	['nothing_to_choose', 7],
	['description', 1],
])('tells whether there is something to choose (%s)', (message, current) => {
	const pinia = createTestingPinia({ createSpy: vi.fn, stubActions: false });
	setActivePinia(pinia);

	useFieldsStore().fields = [
		{ collection: 'articles', field: 'id', schema: { is_primary_key: true }, meta: null },
		{ collection: 'articles', field: 'author', schema: {}, meta: null },
		{ collection: 'authors', field: 'id', schema: { is_primary_key: true }, meta: null },
	] as any;

	useRelationsStore().relations = [
		{ collection: 'articles', field: 'author', related_collection: 'authors', meta: { one_field: null } },
	] as any;

	const wrapper = mount(ConflictsDrawer, {
		props: {
			active: true,
			collection: 'articles',
			primaryKey: 1,
			edits: { author: { id: 7, $__meta: { onlyIf: {} } } },
			// Someone else linked the same item, or another one
			conflicts: [{ collection: 'articles', key: 1, action: 'update', type: 'changed', field: 'author', current }],
		},
		global: {
			plugins: [i18n, pinia],
			stubs: {
				'v-drawer': { template: '<div><slot /></div>' },
				'v-notice': { template: '<div class="v-notice"><slot /></div>' },
				'v-radio': true,
				'v-icon': true,
				'render-template': true,
			},
			directives: { tooltip: () => undefined },
		},
	});

	expect(wrapper.find('.v-notice').text()).toBe(`edit_conflicts.${message}`);
});

test.each([null, 2])(
	'drops the changes to an item edited in a list that someone else unlinked (%s)',
	async (current) => {
		const pinia = createTestingPinia({ createSpy: vi.fn, stubActions: false });
		setActivePinia(pinia);

		useFieldsStore().fields = [
			{ collection: 'articles', field: 'id', schema: { is_primary_key: true }, meta: null },
			{ collection: 'articles', field: 'comments', type: 'alias', schema: null, meta: { special: ['o2m'] } },
			{ collection: 'comments', field: 'id', schema: { is_primary_key: true }, meta: null },
			{ collection: 'comments', field: 'article', schema: {}, meta: null },
		] as any;

		useRelationsStore().relations = [
			{ collection: 'comments', field: 'article', related_collection: 'articles', meta: { one_field: 'comments' } },
		] as any;

		i18n.global.mergeLocaleMessage('en-US', {
			edit_conflicts: {
				nested_gone: 'gone',
			},
		});

		const wrapper = mount(ConflictsDrawer, {
			props: {
				active: true,
				collection: 'articles',
				primaryKey: 1,
				edits: { comments: { create: [], update: [{ id: 10, text: 'Mine' }], delete: [] } },
				conflicts: [{ collection: 'comments', key: 10, action: 'update', type: 'changed', field: 'article', current }],
			},
			global: {
				plugins: [i18n, pinia],
				stubs: {
					'v-drawer': { template: '<div><slot name="actions" /><slot /></div>' },
					'v-notice': { template: '<div class="v-notice"><slot /></div>' },
					'v-radio': { props: { label: String }, template: '<div class="v-radio">{{ label }}</div>' },
					'v-button': true,
					'v-icon': true,
				},
				directives: { tooltip: () => undefined },
			},
		});

		await flushPromises();

		// Shown like an item that is gone, there is nothing to choose
		expect(wrapper.text()).toContain('comments #10');
		expect(wrapper.text()).toContain('gone');
		expect(wrapper.find('.v-radio').exists()).toBe(false);
		expect(wrapper.find('.versions').exists()).toBe(false);
	}
);

describe('last change', () => {
	const conflict = { field: 'title', current: 'Theirs' };
	const edits = { title: 'Mine' };
	const jane = { id: 'user-jane', first_name: 'Jane', last_name: 'Doe' };

	function mockApi(responses: Record<string, any>) {
		vi.mocked(api.get).mockImplementation(async (url: string) => {
			if (!(url in responses)) throw new Error('Forbidden');
			return { data: { data: responses[url] } };
		});
	}

	function setUser(admin: boolean, activityPermissions: Record<string, any> | null = null) {
		useUserStore().currentUser = { id: 'user-me', role: { id: 'editor', admin_access: admin } } as any;

		usePermissionsStore().permissions = activityPermissions
			? ([{ role: 'editor', collection: 'directus_activity', action: 'read', permissions: activityPermissions }] as any)
			: [];
	}

	function setFields(specials: Record<string, string>) {
		useFieldsStore().fields = [
			{ collection: 'articles', field: 'id', schema: { is_primary_key: true }, meta: null },
			...Object.entries(specials).map(([field, special]) => ({
				collection: 'articles',
				field,
				schema: {},
				meta: { special: [special] },
			})),
		] as any;
	}

	async function changedBy(prepare: () => void) {
		const pinia = createTestingPinia({ createSpy: vi.fn, stubActions: false });
		setActivePinia(pinia);
		prepare();

		const wrapper = mountDrawer(conflict, edits, pinia);
		await flushPromises();

		return wrapper.find('.changed-by');
	}

	test('is read from the fields of the item that track it', async () => {
		mockApi({
			'/items/articles': [{ user_updated: 'user-jane', date_updated: '2026-11-13T10:00:00.000Z' }],
			'/users': [jane],
		});

		const element = await changedBy(() => {
			setUser(false);
			setFields({ user_updated: 'user-updated', date_updated: 'date-updated' });
		});

		expect(element.text()).toContain('Jane Doe');

		expect(api.get).toHaveBeenCalledWith('/items/articles', {
			params: { filter: { id: { _eq: 1 } }, fields: ['user_updated', 'date_updated'], limit: 1 },
		});

		expect(api.get).not.toHaveBeenCalledWith('/activity', expect.anything());
	});

	test('is read from the activity when the item does not track it', async () => {
		mockApi({ '/activity': [{ user: 'user-jane', timestamp: '2026-11-13T10:00:00.000Z' }], '/users': [jane] });

		const element = await changedBy(() => {
			setUser(false, {});
			setFields({});
		});

		expect(element.text()).toContain('Jane Doe');
	});

	test('is not read from the activity when the user can only see a part of it', async () => {
		mockApi({ '/activity': [{ user: 'user-me', timestamp: '2026-11-13T10:00:00.000Z' }], '/users': [] });

		const element = await changedBy(() => {
			setUser(false, { user: { _eq: '$CURRENT_USER' } });
			setFields({});
		});

		expect(element.exists()).toBe(false);
		expect(api.get).not.toHaveBeenCalledWith('/activity', expect.anything());
	});

	test('is left out when it can not be read', async () => {
		mockApi({});

		const element = await changedBy(() => {
			setUser(false, {});
			setFields({ user_updated: 'user-updated', date_updated: 'date-updated' });
		});

		expect(element.exists()).toBe(false);
	});
});

describe('unavailable items', () => {
	const messages = {
		edit_conflicts: {
			deleted_by: 'Deleted by {user} {time}',
			item_deleted: 'item deleted',
			item_unavailable: 'item unavailable',
			nested_gone: 'nested gone',
		},
	};

	async function mountUnavailable(conflict: Record<string, any>, activity: Record<string, any>[] | null) {
		vi.mocked(api.get).mockImplementation(async (url: string) => {
			if (url === '/activity' && activity) return { data: { data: activity } };
			if (url === '/users') return { data: { data: [{ id: 'user-jane', first_name: 'Jane', last_name: 'Doe' }] } };
			throw new Error('Forbidden');
		});

		i18n.global.mergeLocaleMessage('en-US', messages);

		const pinia = createTestingPinia({ createSpy: vi.fn, stubActions: false });
		setActivePinia(pinia);

		const edits = conflict.collection ? editInList(conflict.collection, 'translations', Number(conflict.key)) : {};
		const wrapper = mountDrawer({ type: 'unavailable', ...conflict }, edits, pinia);
		await flushPromises();
		return wrapper;
	}

	test('are shown as deleted when the activity of the deletion can be read', async () => {
		const wrapper = await mountUnavailable({}, [{ user: 'user-jane', timestamp: '2026-11-13T10:00:00.000Z' }]);

		expect(api.get).toHaveBeenCalledWith('/activity', {
			params: expect.objectContaining({
				filter: { collection: { _eq: 'articles' }, item: { _eq: '1' }, action: { _in: ['delete'] } },
			}),
		});

		expect(wrapper.find('.v-notice:not(:first-child)').text()).toBe('item deleted');
		expect(wrapper.find('.changed-by').text()).toContain('Deleted by Jane Doe');
	});

	test.each([
		['the activity of the deletion can not be read', null],
		['there is no activity of a deletion', []],
	])('are not shown as deleted when %s', async (_title, activity) => {
		const wrapper = await mountUnavailable({ collection: 'articles_translations', key: 10 }, activity);

		expect(wrapper.text()).toContain('nested gone');
		expect(wrapper.find('.changed-by').exists()).toBe(false);

		// The changes to a nested item that is gone are dropped, there is nothing to choose
		expect(wrapper.find('v-radio-stub').exists()).toBe(false);
	});

	test('list the changes to a nested item that is gone', async () => {
		vi.mocked(api.get).mockRejectedValue(new Error('Forbidden'));
		i18n.global.mergeLocaleMessage('en-US', messages);

		const conflicts = [{ collection: 'comments', key: 7, action: 'update', type: 'unavailable' }];

		const pinia = createTestingPinia({ createSpy: vi.fn, stubActions: false });
		setActivePinia(pinia);
		const edits = editInList('comments', 'comments', 7);

		// The page that shows the conflicts keeps the values the item drawers loaded
		const Page = defineComponent({
			setup() {
				provideDetectConflicts(true)!.set('comments', 7, { id: 7, text: 'As loaded' });

				return () => h(ConflictsDrawer, { active: true, collection: 'articles', primaryKey: 1, edits, conflicts });
			},
		});

		const wrapper = mount(Page, {
			global: {
				plugins: [i18n, pinia],
				stubs: {
					'v-drawer': { template: '<div><slot name="actions" /><slot /></div>' },
					'v-notice': { template: '<div class="v-notice"><slot /></div>' },
					'v-form': {
						props: { collection: String, primaryKey: Number, initialValues: Object, disabled: Boolean },
						template:
							'<div class="loaded">{{ collection }} {{ primaryKey }} {{ initialValues.text }} {{ disabled }}</div>',
					},
					'v-button': true,
					'v-icon': true,
				},
				directives: { tooltip: () => undefined },
			},
		});

		await flushPromises();

		expect(wrapper.text()).toContain('nested gone');
		expect(wrapper.find('.dropped-item .type-label').text()).toBe('comments #7');
		expect(wrapper.find('.dropped-change').text()).toBe('textMine');
	});

	test('show a nested item that is gone on one line, as the list shows it', async () => {
		vi.mocked(api.get).mockRejectedValue(new Error('Forbidden'));
		i18n.global.mergeLocaleMessage('en-US', messages);

		const pinia = createTestingPinia({ createSpy: vi.fn, stubActions: false });
		setActivePinia(pinia);

		useRelationsStore().relations = [
			{ collection: 'comments', field: 'article', related_collection: 'articles', meta: { one_field: 'comments' } },
		] as any;

		useFieldsStore().fields = [
			{
				collection: 'articles',
				field: 'comments',
				type: 'alias',
				schema: null,
				meta: { special: ['o2m'], options: { template: '{{text}}' } },
			},
		] as any;

		const conflicts = [{ collection: 'comments', key: 7, action: 'update', type: 'unavailable' }];
		const edits = editInList('comments', 'comments', 7);

		const Page = defineComponent({
			setup() {
				provideDetectConflicts(true)!.set('comments', 7, { id: 7, text: 'As loaded' });

				return () => h(ConflictsDrawer, { active: true, collection: 'articles', primaryKey: 1, edits, conflicts });
			},
		});

		const wrapper = mount(Page, {
			global: {
				plugins: [i18n, pinia],
				stubs: {
					'v-drawer': { template: '<div><slot name="actions" /><slot /></div>' },
					'v-notice': { template: '<div class="v-notice"><slot /></div>' },
					'render-template': {
						props: { template: String, item: Object },
						template: '<span class="summary">{{ template }} {{ item.text }}</span>',
					},
					'v-form': { template: '<div class="loaded" />' },
					'v-button': true,
					'v-icon': true,
				},
				directives: { tooltip: () => undefined },
			},
		});

		await flushPromises();

		expect(wrapper.find('.dropped-item .summary').text()).toBe('{{text}} As loaded');
	});

	test('can not be resolved for the item itself', async () => {
		const wrapper = await mountUnavailable({}, []);

		expect(wrapper.text()).toContain('item unavailable');
		expect(wrapper.find('v-button-stub').attributes('disabled')).toBe('true');
	});
});

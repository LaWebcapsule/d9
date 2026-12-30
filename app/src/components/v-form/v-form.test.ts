import { useFieldsStore } from '@/stores/fields';
import { createTestingPinia } from '@pinia/testing';
import { shallowMount } from '@vue/test-utils';
import { setActivePinia } from 'pinia';
import { expect, test, vi } from 'vitest';
import { Ref } from 'vue';
import { createI18n } from 'vue-i18n';
import FormField from './form-field.vue';
import VForm from './v-form.vue';

const i18n = createI18n({ legacy: false, missingWarn: false, locale: 'en-US', messages: { 'en-US': {} } });

const field = (name: string, meta = {}) => ({
	collection: 'addresses',
	field: name,
	name,
	type: 'integer',
	schema: {},
	meta: { interface: 'input', hidden: false, group: null, special: null, ...meta },
});

test('conditions and other interfaces get the key of a selected item, its own interface the conditions', () => {
	const pinia = createTestingPinia({ createSpy: vi.fn, stubActions: false });
	setActivePinia(pinia);

	const fields = [
		field('country'),
		field('region', {
			hidden: true,
			conditions: [{ name: 'France', rule: { _and: [{ country: { _eq: 1 } }] }, hidden: false }],
		}),
	] as any;

	useFieldsStore().fields = fields;

	const country = { id: 1, $__meta: { onlyIf: {} } };

	const wrapper = shallowMount(VForm, {
		props: { fields, initialValues: { country: 2 }, modelValue: { country } },
		global: { plugins: [i18n, pinia] },
	});

	const formFields = wrapper.findAllComponents(FormField);

	expect(formFields.map((formField) => formField.props('field').field)).toEqual(['country', 'region']);
	expect(formFields[0]!.props('modelValue')).toEqual(country);

	const { provides } = wrapper.vm.$ as unknown as { provides: { values: Ref<Record<string, any>> } };
	expect(provides.values.value).toEqual({ country: 1 });
});

import { createTestingPinia } from '@pinia/testing';
import { mount } from '@vue/test-utils';
import { GlobalMountOptions } from '@vue/test-utils/dist/types';
import { setActivePinia } from 'pinia';
import { expect, test, vi } from 'vitest';
import { createI18n } from 'vue-i18n';

import MarkdownDirective from '@/directives/markdown';
import CrystalParallax from './components/crystal-parallax.vue';
import PublicView from './public-view.vue';

const i18n = createI18n({ legacy: false });

const global: GlobalMountOptions = {
	directives: { md: MarkdownDirective },
	plugins: [i18n],
};

// silences locale message not found warnings
vi.spyOn(i18n.global, 't').mockImplementation((key: any) => key);

function mountWithProjectColor(project_color: string | null) {
	setActivePinia(
		createTestingPinia({
			createSpy: vi.fn,
			initialState: {
				serverStore: {
					info: {
						project: {
							project_name: null,
							project_descriptor: null,
							project_logo: null,
							project_color,
							default_language: null,
							public_foreground: null,
							public_background: null,
							public_note: null,
							custom_css: null,
						},
					},
				},
			},
		})
	);

	return mount(PublicView, { global, shallow: true });
}

test('Uses a hex project color for the background art', () => {
	const wrapper = mountWithProjectColor('#FF0000');

	expect(wrapper.findComponent(CrystalParallax).props('color')).toBe('#FF0000');
});

test.each(['red;background:url(x)', 'not a color', null])(
	'Falls back to the default color for the project color %s',
	(color) => {
		// --primary isn't set in the test environment, so the hard-coded default is used
		const wrapper = mountWithProjectColor(color);

		expect(wrapper.findComponent(CrystalParallax).props('color')).toBe('#6644FF');
	}
);

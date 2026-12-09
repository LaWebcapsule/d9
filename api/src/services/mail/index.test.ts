import type { SchemaOverview } from '@wbce-d9/types';
import knex from 'knex';
import { MockClient, createTracker } from 'knex-mock-client';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import env from '../../env.js';
import { InvalidPayloadException } from '../../exceptions/index.js';
import { MailService } from './index.js';

// The template folders are read when the service module loads: the env mock creates a temporary extensions folder
vi.mock('../../env.js', async (importOriginal) => {
	const { mkdtempSync } = await import('node:fs');
	const { tmpdir } = await import('node:os');
	const { join } = await import('node:path');
	const actual = await importOriginal<typeof import('../../env.js')>();
	const extensions = mkdtempSync(join(tmpdir(), 'd9-mail-'));
	return { ...actual, default: { ...actual.default, EXTENSIONS_PATH: extensions, EMAIL_VERIFY_SETUP: false } };
});

vi.mock('../../mailer.js', () => ({
	default: () => ({ sendMail: async (options: { html: string }) => options }),
}));

vi.mock('../../database/index.js', () => ({ default: vi.fn() }));

describe('Services / Mail / templates', () => {
	const root = env['EXTENSIONS_PATH'];
	const db = knex.default({ client: MockClient });
	const tracker = createTracker(db);
	const service = new MailService({ knex: db, schema: {} as SchemaOverview });

	const render = async (name: string, data: Record<string, string> = {}) => {
		const sent = await service.send<{ html: string }>({ to: 'a@example.com', template: { name, data } });
		return sent.html;
	};

	beforeAll(() => {
		tracker.on.select('directus_settings').response([]);

		const templates = path.join(root, 'templates');
		mkdirSync(path.join(templates, 'sub'), { recursive: true });
		writeFileSync(path.join(templates, 'custom.liquid'), 'CUSTOM {{ greeting }}');
		writeFileSync(path.join(templates, 'sub', 'nested.liquid'), 'NESTED');
		writeFileSync(path.join(templates, 'my.tpl.liquid'), 'DOTTED');

		// Outside both template folders: must never be rendered
		writeFileSync(path.join(root, 'outside.liquid'), 'OUTSIDE');
	});

	afterAll(() => {
		rmSync(root, { recursive: true, force: true });
	});

	test('renders a custom template from the extensions folder', async () => {
		expect(await render('custom', { greeting: 'hello' })).toBe('CUSTOM hello');
	});

	test('falls back to the system templates', async () => {
		expect(await render('base', { projectName: 'Acme' })).toContain('Acme Email Service');
	});

	test('escapes the project values in the base layout but keeps the body html raw', async () => {
		const html = await render('base', {
			projectName: '<script>alert(1)</script>"',
			projectColor: 'red" onmouseover="alert(1)',
			projectLogo: 'x" onerror="alert(1)',
			url: 'https://example.com/?a=1&b="2"',
			html: '<p class="body">Hello</p>',
		});

		expect(html).not.toContain('<script>');
		expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;&#34; Email Service');
		expect(html).toContain('background-color:red&#34; onmouseover=&#34;alert(1);');
		expect(html).toContain('src="x&#34; onerror=&#34;alert(1)"');
		expect(html).toContain('href="https://example.com/?a=1&amp;b=&#34;2&#34;"');
		expect(html).toContain('<p class="body">Hello</p>');
	});

	test.each(['password-reset', 'user-invitation', 'user-registration'])(
		'escapes the project values in the "%s" template',
		async (name) => {
			const html = await render(name, { projectName: '<b>Acme</b>', url: 'https://example.com/" onclick="x' });

			expect(html).not.toContain('<b>Acme</b>');
			expect(html).toContain('&lt;b&gt;Acme&lt;/b&gt;');
			expect(html).toContain('href="https://example.com/&#34; onclick=&#34;x"');
		}
	);

	test('renders templates in subfolders and names containing a dot', async () => {
		expect(await render('sub/nested')).toBe('NESTED');
		expect(await render('my.tpl')).toBe('DOTTED');
	});

	test.each(['missing', '../outside', path.join(root, 'outside')])(
		'rejects "%s" as a missing template',
		async (name) => {
			await expect(render(name)).rejects.toThrow(new InvalidPayloadException(`Template "${name}" doesn't exist.`));
		}
	);
});

describe('Services / Mail / project color', () => {
	const send = async (project_color: unknown) => {
		const db = knex.default({ client: MockClient });
		createTracker(db).on.select('directus_settings').response({ project_color });
		const service = new MailService({ knex: db, schema: {} as SchemaOverview });
		const sent = await service.send<{ html: string }>({ to: 'a@example.com', template: { name: 'base', data: {} } });
		return sent.html;
	};

	test.each(['#6644FF', '#64f', '#6644ff80'])('uses the hex project color %s', async (color) => {
		expect(await send(color)).toContain(`background-color:${color};`);
	});

	test.each(['red;background:url(https://example.com/x)', 'red', 'rgb(0,0,0)', '#12345', null])(
		'falls back to the default color for the project color %s',
		async (color) => {
			const html = await send(color);

			expect(html).not.toContain('example.com/x');
			expect(html).toContain('background-color:#546e7a;');
		}
	);
});

import { createRequire } from 'node:module';
import type { Transporter } from 'nodemailer';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import env from './env.js';
import type { MailkubeModule } from './utils/mailkube-transport.js';
import { MailkubeTransport } from './utils/mailkube-transport.js';
import { mainVersion } from './utils/package.js';

const transports: string[] = [];

if (env['EMAIL_SES_CONFIGURED']) {
	transports.push('ses');
}

describe('emails', () => {
	if (!transports.length) {
		test.skip('no transports configured (set EMAIL_SES_CONFIGURED to enable)', () => {});
	}

	for (const transport of transports) {
		test(`should work with ${transport} transport`, async () => {
			env['EMAIL_TRANSPORT'] = transport;

			const mailerModule = await import('./mailer.js?' + transport); //reload the module as it maintains a cache

			const mailer = mailerModule.default(); //point to "getMailer()" function

			await expect(Promise.resolve(mailer.verify())).resolves.toBeTruthy(); //Server.health only check this to be defined
		});
	}
});

describe('mailkube transport', () => {
	// Loaded the way mailer.ts loads it, so no file imports the optional SDK statically
	const mailkube: MailkubeModule = createRequire(import.meta.url)('@mailkube/mailkube-node');
	const keys = ['EMAIL_TRANSPORT', 'EMAIL_MAILKUBE_API_KEY', 'EMAIL_MAILKUBE_USER_AGENT_SUFFIX'];
	const saved = Object.fromEntries(keys.map((key) => [key, env[key]]));

	let infoStatus = 200;
	const requests: { method: string; headers: Record<string, string> }[] = [];

	// The SDK binds fetch when the client is built, so it is stubbed once and its answers change per case
	const fetch = vi.fn(async (url: string, init: RequestInit) => {
		requests.push({ method: init.method ?? 'GET', headers: init.headers as Record<string, string> });

		if (url.endsWith('/api-keys/me') && infoStatus !== 200) {
			return new Response(JSON.stringify({ name: 'invalid_api_key', message: 'Invalid', statusCode: infoStatus }), {
				status: infoStatus,
			});
		}

		if (url.endsWith('/api-keys/me')) {
			return new Response(JSON.stringify({ key_id: 'key_1', domain: { name: 'example.com' }, organization: {} }));
		}

		return new Response(JSON.stringify({ id: '8f6c5b9e-0000-4000-8000-000000000001' }));
	});

	const getMailer = async (name: string, values: Record<string, unknown>) => {
		Object.assign(env, { EMAIL_TRANSPORT: 'mailkube', EMAIL_MAILKUBE_API_KEY: 'mk_test' }, values);

		const mailerModule = await import('./mailer.js?mailkube-' + name); // a fresh module per case, as it caches the transporter
		return mailerModule.default();
	};

	const userAgent = async (mailer: Transporter) => {
		await mailer.sendMail({ from: 'no-reply@example.com', to: 'user@example.com', text: 'Hello' });
		return requests.at(-1)!.headers['User-Agent'];
	};

	beforeAll(() => {
		vi.stubGlobal('fetch', fetch);
	});

	beforeEach(() => {
		vi.stubEnv('MAILKUBE_API_KEY', undefined);
		vi.stubEnv('MAILKUBE_BASE_URL', undefined);
		vi.stubEnv('MAILKUBE_LOG', undefined);
		infoStatus = 200;
		requests.length = 0;
	});

	afterEach(() => {
		Object.assign(env, saved);
		vi.unstubAllEnvs();
	});

	afterAll(() => {
		vi.unstubAllGlobals();
	});

	test('sends through the Mailkube transport with the key and a d9 User-Agent', async () => {
		const mailer = await getMailer('default', {});

		expect(mailer.transporter).toBeInstanceOf(MailkubeTransport);
		expect(await userAgent(mailer)).toBe(`mailkube-node/${mailkube.version} d9/${mainVersion}`);
		expect(requests[0]!.headers['Authorization']).toBe('Bearer mk_test');
	});

	test('matches the transport name in any case', async () => {
		const mailer = await getMailer('case', { EMAIL_TRANSPORT: 'Mailkube' });

		expect(mailer.transporter).toBeInstanceOf(MailkubeTransport);
	});

	test.each([
		['custom', 'acme/2.0', 'acme/2.0'],
		['empty', '', `d9/${mainVersion}`],
		['numeric', 2, '2'],
	])('takes a %s User-Agent suffix', async (name, suffix, expected) => {
		const mailer = await getMailer('suffix-' + name, { EMAIL_MAILKUBE_USER_AGENT_SUFFIX: suffix });

		expect(await userAgent(mailer)).toBe(`mailkube-node/${mailkube.version} ${expected}`);
	});

	test('trims the newline a key file leaves', async () => {
		const mailer = await getMailer('key-file', { EMAIL_MAILKUBE_API_KEY: 'mk_test\n' });

		await userAgent(mailer);

		expect(requests[0]!.headers['Authorization']).toBe('Bearer mk_test');
	});

	test('verifies the key the way the health check does', async () => {
		await expect(Promise.resolve((await getMailer('verify-ok', {})).verify())).resolves.toBe(true);

		infoStatus = 403;

		await expect(Promise.resolve((await getMailer('verify-ko', {})).verify())).rejects.toMatchObject({
			name: 'AuthenticationError',
			statusCode: 403,
		});
	});

	test('returns a transporter without a key, whose check then fails', async () => {
		const mailer = await getMailer('no-key', { EMAIL_MAILKUBE_API_KEY: undefined });

		expect(mailer.transporter).toBeInstanceOf(MailkubeTransport);
		await expect(Promise.resolve(mailer.verify())).rejects.toMatchObject({ name: 'MailkubeError' });
		expect(requests).toEqual([]);
	});
});

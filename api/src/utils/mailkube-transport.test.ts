import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import nodemailer from 'nodemailer';
import type { SendMailOptions } from 'nodemailer';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { MailkubeClientOptions, MailkubeModule } from './mailkube-transport.js';
import { MailkubeTransport } from './mailkube-transport.js';

// Loaded the way mailer.ts loads it, so no file imports the optional SDK statically
const mailkube: MailkubeModule & Record<string, any> = createRequire(import.meta.url)('@mailkube/mailkube-node');

const API = 'https://api.mailkube.com/mta/v1/';
const KEY_INFO = { key_id: 'key_1', domain: { name: 'example.com' }, organization: { name: 'Acme', alias: 'acme' } };

type Answer = { status: number; body?: unknown };

interface Request {
	method: string;
	url: string;
	headers: Record<string, string>;
	body: any;
}

const requests: Request[] = [];
const answers: { send: Answer; info: Answer } = { send: { status: 200 }, info: { status: 200 } };

const fetch = vi.fn(async (url: string | URL | globalThis.Request, init?: RequestInit) => {
	const request: Request = {
		method: init?.method ?? 'GET',
		url: String(url),
		headers: init?.headers as Record<string, string>,
		body: init?.body ? JSON.parse(String(init.body)) : undefined,
	};

	requests.push(request);

	let answer: Answer = { status: 404, body: { name: 'not_found', message: 'Not found', statusCode: 404 } };

	if (request.method === 'POST' && request.url === `${API}emails`) answer = answers.send;
	if (request.method === 'GET' && request.url === `${API}api-keys/me`) answer = answers.info;

	return new Response(JSON.stringify(answer.body), { status: answer.status });
}) as unknown as typeof globalThis.fetch;

function apiError(status: number, name: string) {
	return { status, body: { name, message: `${name} message`, statusCode: status } };
}

function createTransport(options: MailkubeClientOptions = { apiKey: 'mk_test', fetch }, module = mailkube) {
	const transport = new MailkubeTransport(module, options);
	return { transport, mailer: nodemailer.createTransport(transport) };
}

function send(message: Partial<SendMailOptions>) {
	return createTransport().mailer.sendMail({
		from: 'no-reply@example.com',
		to: 'user@example.com',
		subject: 'Hello',
		html: '<p>Hello</p>',
		...message,
	});
}

const sent = () => requests.filter((request) => request.method === 'POST');
const checks = () => requests.filter((request) => request.method === 'GET');
const lastBody = () => sent().at(-1)!.body;

beforeEach(() => {
	vi.stubEnv('MAILKUBE_API_KEY', undefined);
	vi.stubEnv('MAILKUBE_BASE_URL', undefined);
	vi.stubEnv('MAILKUBE_LOG', undefined);
	requests.length = 0;
	answers.send = { status: 200, body: { id: '8f6c5b9e-0000-4000-8000-000000000001', message_id: '<1@mailkube>' } };
	answers.info = { status: 200, body: KEY_INFO };
});

afterEach(() => {
	vi.unstubAllEnvs();
	vi.useRealTimers();
});

describe('send', () => {
	test('maps addresses, subject and bodies to the request', async () => {
		await send({
			from: { name: 'Acme "Mail" \\ Inc.', address: 'no-reply@example.com' },
			to: ['Jane Doe <jane@example.com>', 'john@example.com'],
			cc: 'cc@example.com',
			bcc: ['bcc@example.com'],
			replyTo: 'Support <support@example.com>',
			text: 'Hello',
		});

		expect(lastBody()).toEqual({
			from: '"Acme \\"Mail\\" \\\\ Inc." <no-reply@example.com>',
			to: ['"Jane Doe" <jane@example.com>', 'john@example.com'],
			cc: ['cc@example.com'],
			bcc: ['bcc@example.com'],
			reply_to: ['"Support" <support@example.com>'],
			subject: 'Hello',
			html: '<p>Hello</p>',
			text: 'Hello',
		});
	});

	test('leaves absent fields out of the request', async () => {
		await send({ html: undefined, text: 'Hello', alternatives: [] });

		expect(lastBody()).toEqual({
			from: 'no-reply@example.com',
			to: ['user@example.com'],
			subject: 'Hello',
			text: 'Hello',
		});
	});

	test('sends an empty subject when there is none', async () => {
		await send({ subject: undefined });

		expect(lastBody().subject).toBe('');
	});

	test('sends the members of a group', async () => {
		await send({ to: 'Team: a@example.com, B <b@example.com>;' });

		expect(lastBody().to).toEqual(['a@example.com', '"B" <b@example.com>']);
	});

	test('sends custom, threading and priority headers', async () => {
		await send({
			headers: { 'X-Custom': 'value' },
			inReplyTo: '<parent@example.com>',
			references: ['<root@example.com>', '<parent@example.com>'],
			priority: 'high',
		});

		expect(lastBody().headers).toEqual({
			'X-Custom': 'value',
			'in-reply-to': '<parent@example.com>',
			references: '<root@example.com> <parent@example.com>',
			'X-Priority': '1 (Highest)',
			'X-MSMail-Priority': 'High',
			Importance: 'High',
		});
	});

	test('sends no priority header without a priority', async () => {
		await send({ headers: { 'X-Custom': 'value' } });

		expect(lastBody().headers).toEqual({ 'X-Custom': 'value' });
	});

	test('sends every kind of attachment as base64', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'd9-mailkube-'));
		const file = join(dir, 'report.txt');
		const content = Buffer.from('Hello, attachment').toString('base64');

		writeFileSync(file, 'Hello, attachment');

		try {
			await send({
				attachments: [
					{ filename: 'buffer.txt', content: Buffer.from('Hello, attachment') },
					{ filename: 'string.txt', content: 'Hello, attachment' },
					{ filename: 'base64.txt', content, encoding: 'base64' },
					{ filename: 'hex.txt', content: Buffer.from('Hello, attachment').toString('hex'), encoding: 'hex' },
					{ path: file },
					{ filename: 'data.txt', path: `data:text/plain;base64,${content}` },
					{ filename: 'report.pdf', content: 'Hello, attachment', contentType: 'application/x-custom' },
				],
			});
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}

		expect(lastBody().attachments).toEqual([
			{ filename: 'buffer.txt', content, content_type: 'text/plain' },
			{ filename: 'string.txt', content, content_type: 'text/plain' },
			{ filename: 'base64.txt', content, content_type: 'text/plain' },
			{ filename: 'hex.txt', content, content_type: 'text/plain' },
			{ filename: 'report.txt', content, content_type: 'text/plain' },
			{ filename: 'data.txt', content, content_type: 'text/plain' },
			{ filename: 'report.pdf', content, content_type: 'application/x-custom' },
		]);
	});

	test('rejects with the error of a missing attachment file, before any request', async () => {
		await expect(send({ attachments: [{ path: '/nonexistent/d9-mailkube.txt' }] })).rejects.toMatchObject({
			code: 'ENOENT',
		});

		expect(requests).toEqual([]);
	});

	test.each<[string, Partial<SendMailOptions>]>([
		['raw', { raw: 'Subject: Hello\r\n\r\nHello' }],
		['amp', { amp: '<!doctype html><html ⚡4email></html>' }],
		['icalEvent', { icalEvent: { method: 'REQUEST', content: 'BEGIN:VCALENDAR' } }],
		['alternatives', { alternatives: [{ contentType: 'text/x-web-markdown', content: '**Hello**' }] }],
		['cid', { attachments: [{ filename: 'logo.png', content: 'logo', cid: 'logo@d9' }] }],
	])('refuses "%s" before any request', async (field, message) => {
		await expect(send(message)).rejects.toThrow(`"${field}"`);

		expect(requests).toEqual([]);
	});

	test("resolves with Mailkube's ids", async () => {
		const info = await send({});

		expect(info).toEqual({
			envelope: { from: 'no-reply@example.com', to: ['user@example.com'] },
			messageId: '<1@mailkube>',
			id: '8f6c5b9e-0000-4000-8000-000000000001',
		});
	});

	test('falls back to the id when the response has no Message-ID', async () => {
		answers.send = { status: 200, body: { id: '8f6c5b9e-0000-4000-8000-000000000002' } };

		const info = await send({});

		expect(info.messageId).toBe('8f6c5b9e-0000-4000-8000-000000000002');
	});

	test('rejects with the API error', async () => {
		answers.send = apiError(422, 'validation_error');

		const error = await send({}).catch((error) => error);

		expect(error).toBeInstanceOf(mailkube['InvalidRequestError']);
		expect(error).toMatchObject({ errorName: 'validation_error', statusCode: 422 });
	});

	test('rejects with a connection error when the request fails', async () => {
		const failing = vi.fn(async () => {
			throw new TypeError('fetch failed');
		}) as unknown as typeof globalThis.fetch;

		const { mailer } = createTransport({ apiKey: 'mk_test', fetch: failing });

		await expect(mailer.sendMail({ from: 'a@example.com', to: 'b@example.com', text: 'x' })).rejects.toBeInstanceOf(
			mailkube['ConnectionError']
		);
	});

	test('builds the SDK client once', async () => {
		let built = 0;

		class Counted extends mailkube.Mailkube {
			constructor(options: MailkubeClientOptions) {
				super(options);
				built++;
			}
		}

		const { mailer } = createTransport({ apiKey: 'mk_test', fetch }, { ...mailkube, Mailkube: Counted });

		await mailer.sendMail({ from: 'a@example.com', to: 'b@example.com', text: 'one' });
		await mailer.sendMail({ from: 'a@example.com', to: 'b@example.com', text: 'two' });

		expect(built).toBe(1);
		expect(sent()).toHaveLength(2);
	});
});

describe('verify', () => {
	test('resolves true once the API accepts the key', async () => {
		await expect(createTransport().mailer.verify()).resolves.toBe(true);

		expect(checks()).toHaveLength(1);
		expect(checks()[0]!.headers['Authorization']).toBe('Bearer mk_test');
	});

	test('rejects with the API error when the key cannot send', async () => {
		answers.info = apiError(403, 'invalid_api_key');

		const error = await createTransport()
			.mailer.verify()
			.catch((error) => error);

		expect(error).toBeInstanceOf(mailkube['AuthenticationError']);
		expect(error).toMatchObject({ errorName: 'invalid_api_key', statusCode: 403 });
	});

	test('calls back with the result', async () => {
		const { mailer } = createTransport();
		const callback = vi.fn();

		expect(mailer.verify(callback)).toBeUndefined();
		await vi.waitFor(() => expect(callback).toHaveBeenCalledWith(null, true));
	});

	test('calls back with the error', async () => {
		answers.info = apiError(403, 'invalid_api_key');

		const callback = vi.fn();

		createTransport().mailer.verify(callback);

		await vi.waitFor(() => expect(callback).toHaveBeenCalledWith(expect.any(mailkube['AuthenticationError'])));
	});

	test('reuses a success for 5 minutes, sharing a check in flight', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });

		const { mailer } = createTransport();

		await Promise.all([mailer.verify(), mailer.verify()]);
		expect(checks()).toHaveLength(1);

		vi.advanceTimersByTime(5 * 60 * 1000 - 1);
		await mailer.verify();
		expect(checks()).toHaveLength(1);

		vi.advanceTimersByTime(1);
		await mailer.verify();
		expect(checks()).toHaveLength(2);
	});

	test('keeps a success through a rate limit', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });

		const { mailer } = createTransport();

		await mailer.verify();

		answers.info = apiError(429, 'rate_limit_exceeded');
		vi.advanceTimersByTime(5 * 60 * 1000);

		await expect(mailer.verify()).resolves.toBe(true);
		expect(checks()).toHaveLength(2);
	});

	test('rejects a rate limit without an earlier success', async () => {
		answers.info = apiError(429, 'rate_limit_exceeded');

		await expect(createTransport().mailer.verify()).rejects.toBeInstanceOf(mailkube['RateLimitError']);
	});

	test('reports a key revoked after a success', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });

		const { mailer } = createTransport();

		await mailer.verify();

		answers.info = apiError(403, 'invalid_api_key');
		vi.advanceTimersByTime(5 * 60 * 1000);

		await expect(mailer.verify()).rejects.toBeInstanceOf(mailkube['AuthenticationError']);
	});

	test('reuses a failure for 1 minute, then checks again', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		answers.info = apiError(403, 'invalid_api_key');

		const { mailer } = createTransport();

		await expect(mailer.verify()).rejects.toThrow();

		answers.info = { status: 200, body: KEY_INFO };
		vi.advanceTimersByTime(60 * 1000 - 1);
		await expect(mailer.verify()).rejects.toThrow();
		expect(checks()).toHaveLength(1);

		vi.advanceTimersByTime(1);
		await expect(mailer.verify()).resolves.toBe(true);
		expect(checks()).toHaveLength(2);
	});
});

describe('configuration', () => {
	test('a missing key fails the send and the check, not the construction', async () => {
		const { mailer } = createTransport({ fetch });

		await expect(mailer.sendMail({ from: 'a@example.com', to: 'b@example.com', text: 'x' })).rejects.toBeInstanceOf(
			mailkube['MailkubeError']
		);

		await expect(mailer.verify()).rejects.toBeInstanceOf(mailkube['MailkubeError']);
		expect(requests).toEqual([]);
	});

	test("carries the SDK's name and version, and the User-Agent suffix", async () => {
		const { transport, mailer } = createTransport({ apiKey: 'mk_test', fetch, userAgentSuffix: 'd9/1.2.3' });

		expect(transport.name).toBe('Mailkube');
		expect(transport.version).toBe(mailkube.version);

		await mailer.verify();

		expect(checks()[0]!.headers['User-Agent']).toBe(`mailkube-node/${mailkube.version} d9/1.2.3`);
	});
});

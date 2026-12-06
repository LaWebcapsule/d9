import type { SchemaOverview } from '@wbce-d9/types';
import knex from 'knex';
import { MockClient, createTracker } from 'knex-mock-client';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import logger from '../../logger.js';
import { MailService } from './index.js';

vi.mock('../../env.js', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../../env.js')>();

	return {
		...actual,
		default: {
			...actual.default,
			EMAIL_TRANSPORT: 'mailkube',
			EMAIL_MAILKUBE_API_KEY: 'mk_test',
			EMAIL_FROM: 'no-reply@example.com',
			EMAIL_VERIFY_SETUP: true,
		},
	};
});

vi.mock('../../database/index.js', () => ({ default: vi.fn() }));

vi.mock('../../logger.js', () => ({ default: { warn: vi.fn(), info: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

type Answer = { status: number; body: unknown };

const error = (status: number, name: string): Answer => ({ status, body: { name, message: name, statusCode: status } });

describe('Services / Mail / Mailkube', () => {
	const db = knex.default({ client: MockClient });
	const tracker = createTracker(db);
	const requests: { method: string; url: string; body: any }[] = [];
	const answers: { send: Answer; info: Answer } = { send: { status: 200, body: {} }, info: { status: 200, body: {} } };

	// The SDK binds fetch when the client is built, and the transporter is built once for the file
	const fetch = vi.fn(async (url: string, init: RequestInit) => {
		requests.push({ method: init.method!, url, body: init.body ? JSON.parse(String(init.body)) : undefined });

		const answer = url.endsWith('/api-keys/me') ? answers.info : answers.send;

		return new Response(JSON.stringify(answer.body), { status: answer.status });
	});

	const checks = () => requests.filter((request) => request.method === 'GET');
	const service = () => new MailService({ knex: db, schema: {} as SchemaOverview });

	beforeAll(() => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.stubGlobal('fetch', fetch);
		vi.stubEnv('MAILKUBE_API_KEY', undefined);
		vi.stubEnv('MAILKUBE_BASE_URL', undefined);
		vi.stubEnv('MAILKUBE_LOG', undefined);
		tracker.on.select('directus_settings').response({ project_name: 'Acme, Inc.' });
	});

	beforeEach(() => {
		answers.send = { status: 200, body: { id: '8f6c5b9e-0000-4000-8000-000000000001', message_id: '<1@mailkube>' } };
		answers.info = { status: 200, body: { key_id: 'key_1', domain: { name: 'example.com' }, organization: {} } };
	});

	afterAll(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
	});

	test('two services verify the key once between them', async () => {
		service();
		service();

		await vi.waitFor(() => expect(checks()).toHaveLength(1));
		await new Promise((resolve) => setTimeout(resolve, 10));

		expect(checks()).toHaveLength(1);
		expect(logger.warn).not.toHaveBeenCalled();
	});

	test('sends a password reset through the Mailkube API', async () => {
		const url = 'https://d9.example.com/admin/reset-password?token=abc';

		const info = await service().send<{ messageId: string }>({
			to: 'user@example.com',
			subject: 'Password Reset Request',
			template: { name: 'password-reset', data: { url, email: 'user@example.com' } },
		});

		const sent = requests.filter((request) => request.method === 'POST');

		expect(sent).toHaveLength(1);

		expect(sent[0]).toMatchObject({
			url: 'https://api.mailkube.com/mta/v1/emails',
			body: {
				from: '"Acme, Inc." <no-reply@example.com>',
				to: ['user@example.com'],
				subject: 'Password Reset Request',
			},
		});

		expect(sent[0]!.body.html).toContain(url);
		expect(info.messageId).toBe('<1@mailkube>');
	});

	test('rejects a send with the API error', async () => {
		answers.send = error(422, 'validation_error');

		await expect(
			service().send({ to: 'user@example.com', subject: 'Hello', html: '<p>Hello</p>' })
		).rejects.toMatchObject({
			name: 'InvalidRequestError',
			errorName: 'validation_error',
			statusCode: 422,
		});
	});

	test('logs a key that cannot send', async () => {
		vi.setSystemTime(Date.now() + 5 * 60 * 1000);
		answers.info = error(403, 'invalid_api_key');

		service();

		await vi.waitFor(() => expect(logger.warn).toHaveBeenCalledWith('Email connection failed:'));
		expect(logger.warn).toHaveBeenCalledWith(expect.objectContaining({ name: 'AuthenticationError', statusCode: 403 }));
		expect(checks()).toHaveLength(2);
	});
});

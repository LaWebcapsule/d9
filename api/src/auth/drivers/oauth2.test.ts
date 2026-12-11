import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { describe, expect, test, vi } from 'vitest';
import env from '../../env.js';
import { createOAuth2AuthRouter } from './oauth2.js';

vi.mock('../../env', () => {
	const MOCK_ENV = {
		SECRET: 'test',
		PUBLIC_URL: 'https://app.example',
		EXTENSIONS_PATH: './extensions',
		EMAIL_TEMPLATES_PATH: './templates',
	};

	return {
		default: MOCK_ENV,
		getEnv: () => MOCK_ENV,
	};
});

vi.mock('../../services/users.js', () => ({
	UsersService: vi.fn(),
}));

vi.mock('../../logger.js', () => ({
	default: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn(), trace: vi.fn() },
}));

vi.mock('../../auth.js', () => ({
	getAuthProvider: vi.fn(),
}));

describe('createOAuth2AuthRouter GET /callback without the login cookie', () => {
	function app() {
		const instance = express();
		instance.use(cookieParser());
		instance.use('/auth/login/myidp', createOAuth2AuthRouter('myidp'));
		return instance;
	}

	test('redirects to the login page when AUTH_<PROVIDER>_DEFAULT_REDIRECT_URL is not set', async () => {
		const res = await request(app()).get('/auth/login/myidp/callback');

		expect(res.status).toBe(302);
		expect(res.headers['location']).toBe('https://app.example/admin/login?reason=INVALID_CREDENTIALS');
	});

	test('keeps the PUBLIC_URL path prefix in the login redirect', async () => {
		env['PUBLIC_URL'] = 'https://app.example/cms/';

		try {
			const res = await request(app()).get('/auth/login/myidp/callback');

			expect(res.status).toBe(302);
			expect(res.headers['location']).toBe('https://app.example/cms/admin/login?reason=INVALID_CREDENTIALS');
		} finally {
			env['PUBLIC_URL'] = 'https://app.example';
		}
	});

	test('redirects to AUTH_<PROVIDER>_DEFAULT_REDIRECT_URL when it is set', async () => {
		env['AUTH_MYIDP_DEFAULT_REDIRECT_URL'] = 'https://front.example/login';

		try {
			const res = await request(app()).get('/auth/login/myidp/callback');

			expect(res.status).toBe(302);
			expect(res.headers['location']).toBe('https://front.example/login?reason=INVALID_CREDENTIALS');
		} finally {
			delete env['AUTH_MYIDP_DEFAULT_REDIRECT_URL'];
		}
	});

	test('keeps the query and fragment of AUTH_<PROVIDER>_DEFAULT_REDIRECT_URL', async () => {
		env['AUTH_MYIDP_DEFAULT_REDIRECT_URL'] = 'https://front.example/login?tenant=acme#signin';

		try {
			const res = await request(app()).get('/auth/login/myidp/callback');

			expect(res.status).toBe(302);

			expect(res.headers['location']).toBe('https://front.example/login?tenant=acme&reason=INVALID_CREDENTIALS#signin');
		} finally {
			delete env['AUTH_MYIDP_DEFAULT_REDIRECT_URL'];
		}
	});
});

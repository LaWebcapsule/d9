import express, { type ErrorRequestHandler } from 'express';
import { Readable } from 'node:stream';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SYSTEM_ASSET_ALLOW_LIST } from '../constants.js';
import { ForbiddenException } from '../exceptions/forbidden.js';
import router from './assets.js';

vi.mock('../env.js', () => {
	const env = { ASSETS_CACHE_TTL: '30d', PUBLIC_URL: '/' };
	return { default: env, getEnv: () => env };
});

vi.mock('../database/index.js', () => {
	const builder = { select: () => builder, from: () => builder, first: async () => undefined };
	return { default: () => builder };
});

vi.mock('../services/payload.js', () => ({ PayloadService: vi.fn() }));

const { getAsset, getAssetInfo } = vi.hoisted(() => ({
	getAsset: vi.fn(),
	getAssetInfo: vi.fn(),
}));

vi.mock('../services/assets.js', () => ({
	AssetsService: class {
		getAsset = getAsset;
		getAssetInfo = getAssetInfo;
	},
}));

const FILE_ID = 'e536aa35-3a81-4fa9-b856-3780584d38d8';

const file = {
	id: FILE_ID,
	storage: 'local',
	filename_disk: 'original.png',
	filename_download: 'original.png',
	title: null,
	type: 'image/png',
	folder: null,
	uploaded_by: null,
	uploaded_on: new Date('2026-01-01T00:00:00.000Z'),
	modified_on: '2026-01-01T00:00:00.000Z',
	charset: null,
	filesize: 7,
	width: 100,
	height: 100,
	duration: null,
	embed: null,
	description: null,
	location: null,
	tags: null,
	metadata: null,
};

const storedOn = new Date('2026-01-01T00:00:00.000Z');

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
	res.status(error.status ?? 500).end();
};

// Stands in for the application-wide policy set in app.ts
const app = express()
	.use((_req, res, next) => {
		res.setHeader('Content-Security-Policy', "script-src 'self'");
		next();
	})
	.use('/assets', router)
	.use(errorHandler);

beforeEach(() => {
	vi.clearAllMocks();

	getAsset.mockImplementation(async () => ({
		stream: Readable.from(['content']),
		file,
		stat: { size: 7, modified: storedOn },
	}));

	getAssetInfo.mockResolvedValue({ file, stat: { size: 7, modified: storedOn } });
});

async function getValidators(path = `/assets/${FILE_ID}`) {
	const response = await request(app).get(path);
	vi.clearAllMocks();

	const { etag, 'last-modified': lastModified } = response.headers;
	if (!etag || !lastModified) throw new Error('The asset was served without validators');

	return { etag, lastModified };
}

describe('GET /assets/:id', () => {
	it('sends the validators with the content', async () => {
		const response = await request(app).get(`/assets/${FILE_ID}`);

		expect(response.statusCode).toBe(200);
		expect(response.headers['etag']).toMatch(/^W\/"[0-9a-f]+"$/);
		expect(response.headers['last-modified']).toBe('Thu, 01 Jan 2026 00:00:00 GMT');
		expect(getAsset).toHaveBeenCalledWith(FILE_ID, {}, undefined);
		expect(getAssetInfo).not.toHaveBeenCalled();
	});

	it('answers a matching If-None-Match with a 304 without opening the asset stream', async () => {
		const { etag } = await getValidators();

		const response = await request(app).get(`/assets/${FILE_ID}`).set('If-None-Match', etag);

		expect(response.statusCode).toBe(304);
		expect(response.headers['etag']).toBe(etag);
		expect(response.headers['cache-control']).toBe('public, max-age=2592000');
		expect(getAssetInfo).toHaveBeenCalledOnce();
		expect(getAsset).not.toHaveBeenCalled();
	});

	it('sends the content for an If-Modified-Since alone, which a replacement within the same second would match', async () => {
		const { lastModified } = await getValidators();
		const replaced = { ...file, modified_on: '2026-01-01T00:00:00.500Z', filesize: 8 };

		getAsset.mockImplementation(async () => ({
			stream: Readable.from(['replaced']),
			file: replaced,
			stat: { size: 8, modified: storedOn },
		}));

		const response = await request(app).get(`/assets/${FILE_ID}`).set('If-Modified-Since', lastModified);

		expect(response.statusCode).toBe(200);
		expect(response.body.toString()).toBe('replaced');
		expect(getAssetInfo).not.toHaveBeenCalled();
	});

	it('ignores If-Modified-Since when If-None-Match matches', async () => {
		const { etag } = await getValidators();

		const response = await request(app)
			.get(`/assets/${FILE_ID}`)
			.set('If-None-Match', etag)
			.set('If-Modified-Since', 'Thu, 01 Jan 2025 00:00:00 GMT');

		expect(response.statusCode).toBe(304);
		expect(getAsset).not.toHaveBeenCalled();
	});

	it('matches an If-None-Match list with a weak comparison', async () => {
		const { etag } = await getValidators();

		const response = await request(app)
			.get(`/assets/${FILE_ID}`)
			.set('If-None-Match', `W/"other", ${etag.slice(2)}`);

		expect(response.statusCode).toBe(304);
	});

	it('sends the content for a matching If-None-Match with Cache-Control: no-cache', async () => {
		const { etag } = await getValidators();

		const response = await request(app)
			.get(`/assets/${FILE_ID}`)
			.set('If-None-Match', etag)
			.set('Cache-Control', 'no-cache');

		expect(response.statusCode).toBe(200);
		expect(response.body.toString()).toBe('content');
	});

	it('answers a HEAD with a matching If-None-Match with a 304', async () => {
		const { etag } = await getValidators();

		const response = await request(app).head(`/assets/${FILE_ID}`).set('If-None-Match', etag);

		expect(response.statusCode).toBe(304);
		expect(getAsset).not.toHaveBeenCalled();
	});

	it('sends the content with a new ETag when the file is replaced', async () => {
		const { etag } = await getValidators();
		const replaced = { ...file, modified_on: '2026-02-01T00:00:00.000Z', filesize: 8 };
		getAssetInfo.mockResolvedValue({ file: replaced, stat: { size: 8, modified: storedOn } });

		getAsset.mockImplementation(async () => ({
			stream: Readable.from(['replaced']),
			file: replaced,
			stat: { size: 8, modified: storedOn },
		}));

		const response = await request(app).get(`/assets/${FILE_ID}`).set('If-None-Match', etag);

		expect(response.statusCode).toBe(200);
		expect(response.headers['etag']).not.toBe(etag);
		expect(response.body.toString()).toBe('replaced');
	});

	it('sends the content when a replacement only changes the type, which selects the asset policy', async () => {
		const { etag } = await getValidators();
		const replaced = { ...file, type: 'application/pdf' };
		getAssetInfo.mockResolvedValue({ file: replaced, stat: { size: 7, modified: storedOn } });

		getAsset.mockImplementation(async () => ({
			stream: Readable.from(['content']),
			file: replaced,
			stat: { size: 7, modified: storedOn },
		}));

		const response = await request(app).get(`/assets/${FILE_ID}`).set('If-None-Match', etag);

		expect(response.statusCode).toBe(200);
		expect(response.headers['etag']).not.toBe(etag);
		expect(response.headers['content-security-policy']).not.toContain('sandbox');
	});

	it('sends the content when the stored file changed without the row, as while a replacement is written', async () => {
		const { etag } = await getValidators();
		const replacedOn = new Date('2026-01-01T00:00:00.500Z');
		getAssetInfo.mockResolvedValue({ file, stat: { size: 7, modified: replacedOn } });

		getAsset.mockImplementation(async () => ({
			stream: Readable.from(['written']),
			file,
			stat: { size: 7, modified: replacedOn },
		}));

		const response = await request(app).get(`/assets/${FILE_ID}`).set('If-None-Match', etag);

		expect(response.statusCode).toBe(200);
		expect(response.headers['etag']).not.toBe(etag);
		expect(response.body.toString()).toBe('written');
	});

	it('answers a 304 with the asset policy rather than the application one', async () => {
		const { etag } = await getValidators();

		const response = await request(app).get(`/assets/${FILE_ID}`).set('If-None-Match', etag);

		expect(response.statusCode).toBe(304);
		expect(response.headers['content-security-policy']).toContain('sandbox');
		expect(response.headers['content-security-policy']).not.toContain("script-src 'self'");
	});

	it('sends the validators of the file it streams when it changed since the revalidation lookup', async () => {
		const replaced = { ...file, modified_on: '2026-02-01T00:00:00.000Z', filesize: 8 };

		getAsset.mockImplementation(async () => ({
			stream: Readable.from(['replaced']),
			file: replaced,
			stat: { size: 8, modified: storedOn },
		}));

		const { etag: replacedEtag } = await getValidators();

		const response = await request(app).get(`/assets/${FILE_ID}`).set('If-None-Match', 'W/"stale"');

		expect(response.statusCode).toBe(200);
		expect(response.headers['etag']).toBe(replacedEtag);
		expect(response.headers['last-modified']).toBe('Sun, 01 Feb 2026 00:00:00 GMT');
	});

	it('leaves the shared system presets untouched', async () => {
		const presets = structuredClone(SYSTEM_ASSET_ALLOW_LIST);

		// Like resolvePreset, which appends to the transforms of the preset it resolves
		getAsset.mockImplementation(async (_id, transformation) => {
			transformation.transforms.push(['toFormat', transformation.format, {}]);
			return { stream: Readable.from(['content']), file, stat: { size: 7, modified: storedOn } };
		});

		const first = await request(app).get(`/assets/${FILE_ID}?key=system-small-cover`).set('Accept', 'image/webp');
		const second = await request(app).get(`/assets/${FILE_ID}?key=system-small-cover`).set('Accept', 'image/webp');

		expect(second.headers['etag']).toBe(first.headers['etag']);
		expect(SYSTEM_ASSET_ALLOW_LIST).toEqual(presets);
	});

	it('negotiates the format of a system preset on every request', async () => {
		await request(app).get(`/assets/${FILE_ID}?key=system-small-cover`).set('Accept', 'image/webp');

		const response = await request(app).get(`/assets/${FILE_ID}?key=system-small-cover`).set('Accept', 'image/jpeg');

		expect(getAsset).toHaveBeenLastCalledWith(FILE_ID, expect.objectContaining({ format: 'jpg' }), undefined);
		expect(response.headers['vary']).toContain('Accept');
	});

	it('answers a 304 for a preset with a matching If-None-Match and an If-Modified-Since', async () => {
		const path = `/assets/${FILE_ID}?key=system-small-cover`;
		const { etag } = (await request(app).get(path)).headers;
		vi.clearAllMocks();

		const response = await request(app)
			.get(path)
			.set('If-None-Match', etag!)
			.set('If-Modified-Since', 'Thu, 01 Jan 2026 00:00:00 GMT');

		expect(response.statusCode).toBe(304);
		expect(getAsset).not.toHaveBeenCalled();
	});

	it('does not send Last-Modified for a preset, which can change under the same key', async () => {
		const response = await request(app).get(`/assets/${FILE_ID}?key=system-small-cover`);

		expect(response.statusCode).toBe(200);
		expect(response.headers['etag']).toMatch(/^W\/"[0-9a-f]+"$/);
		expect(response.headers['last-modified']).toBeUndefined();
	});

	it('resolves the body from a transformation the revalidation left untouched', async () => {
		// Like resolvePreset, which appends to the transforms of the preset it resolves
		getAssetInfo.mockImplementation(async (_id, transformation) => {
			transformation.transforms.push(['toFormat', transformation.format, {}]);
			return { file, stat: { size: 7, modified: storedOn } };
		});

		const response = await request(app)
			.get(`/assets/${FILE_ID}?key=system-small-cover`)
			.set('If-None-Match', 'W/"stale"');

		expect(response.statusCode).toBe(200);

		expect(getAsset).toHaveBeenCalledWith(
			FILE_ID,
			expect.objectContaining({ transforms: [['resize', { width: 64, height: 64, fit: 'cover' }]] }),
			undefined
		);
	});

	it('keeps the same ETag whether the request is conditional or not', async () => {
		getAsset.mockImplementation(async (_id, transformation) => {
			transformation.transforms.push(['toFormat', transformation.format, {}]);
			return { stream: Readable.from(['content']), file, stat: { size: 7, modified: storedOn } };
		});

		const { etag } = (await request(app).get(`/assets/${FILE_ID}?key=system-small-cover`)).headers;
		if (!etag) throw new Error('The asset was served without an ETag');

		const response = await request(app).get(`/assets/${FILE_ID}?key=system-small-cover`).set('If-None-Match', etag);

		expect(response.statusCode).toBe(304);
	});

	it('keeps refusing a forbidden file whatever the validators', async () => {
		const { etag, lastModified } = await getValidators();
		getAssetInfo.mockRejectedValue(new ForbiddenException());

		const response = await request(app)
			.get(`/assets/${FILE_ID}`)
			.set('If-None-Match', etag)
			.set('If-Modified-Since', lastModified);

		expect(response.statusCode).toBe(403);
		expect(response.headers['etag']).toBeUndefined();
	});

	it('drops the validators when the asset cannot be read after a stale revalidation', async () => {
		getAsset.mockRejectedValue(new ForbiddenException());

		const response = await request(app).get(`/assets/${FILE_ID}`).set('If-None-Match', 'W/"stale"');

		expect(response.statusCode).toBe(403);
		expect(response.headers['etag']).toBeUndefined();
		expect(response.headers['last-modified']).toBeUndefined();
	});
});

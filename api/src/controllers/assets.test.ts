import express, { type ErrorRequestHandler } from 'express';
import { Readable } from 'node:stream';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SYSTEM_ASSET_ALLOW_LIST } from '../constants.js';
import { ForbiddenException } from '../exceptions/forbidden.js';
import { RangeNotSatisfiableException } from '../exceptions/range-not-satisfiable.js';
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

const { getAssetInfo, getStream, checkRange } = vi.hoisted(() => ({
	getAssetInfo: vi.fn(),
	getStream: vi.fn(),
	checkRange: vi.fn(),
}));

vi.mock('../services/assets.js', () => ({
	AssetsService: class {
		getAssetInfo = getAssetInfo;
		getStream = getStream;
		checkRange = checkRange;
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

	getAssetInfo.mockResolvedValue({ file, filename: file.filename_disk, stat: { size: 7, modified: storedOn } });
	getStream.mockImplementation(async () => Readable.from(['content']));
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
		expect(getAssetInfo).toHaveBeenCalledWith(FILE_ID, {});
		expect(getStream).toHaveBeenCalledWith(file, file.filename_disk, undefined);
	});

	it('answers a matching If-None-Match with a 304 without opening the asset stream', async () => {
		const { etag } = await getValidators();

		const response = await request(app).get(`/assets/${FILE_ID}`).set('If-None-Match', etag);

		expect(response.statusCode).toBe(304);
		expect(response.headers['etag']).toBe(etag);
		expect(response.headers['cache-control']).toBe('public, max-age=2592000');
		expect(getAssetInfo).toHaveBeenCalledOnce();
		expect(getStream).not.toHaveBeenCalled();
	});

	it('resolves the asset once for an empty If-None-Match', async () => {
		const response = await request(app).get(`/assets/${FILE_ID}`).set('If-None-Match', '');

		expect(response.statusCode).toBe(200);
		expect(getAssetInfo).toHaveBeenCalledOnce();
		expect(getStream).toHaveBeenCalledOnce();
	});

	it('sends the content for an If-Modified-Since alone, which a replacement within the same second would match', async () => {
		const { lastModified } = await getValidators();
		const replaced = { ...file, modified_on: '2026-01-01T00:00:00.500Z', filesize: 8 };

		getAssetInfo.mockResolvedValue({
			file: replaced,
			filename: file.filename_disk,
			stat: { size: 8, modified: storedOn },
		});

		getStream.mockImplementation(async () => Readable.from(['replaced']));

		const response = await request(app).get(`/assets/${FILE_ID}`).set('If-Modified-Since', lastModified);

		expect(response.statusCode).toBe(200);
		expect(response.body.toString()).toBe('replaced');
	});

	it('ignores If-Modified-Since when If-None-Match matches', async () => {
		const { etag } = await getValidators();

		const response = await request(app)
			.get(`/assets/${FILE_ID}`)
			.set('If-None-Match', etag)
			.set('If-Modified-Since', 'Thu, 01 Jan 2025 00:00:00 GMT');

		expect(response.statusCode).toBe(304);
		expect(getStream).not.toHaveBeenCalled();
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
		expect(getStream).not.toHaveBeenCalled();
	});

	it('answers a matching If-None-Match with a 304 whatever the Range', async () => {
		const { etag } = await getValidators();

		const response = await request(app).get(`/assets/${FILE_ID}`).set('If-None-Match', etag).set('Range', 'bytes=500-');

		expect(response.statusCode).toBe(304);
		expect(checkRange).not.toHaveBeenCalled();
		expect(getStream).not.toHaveBeenCalled();
	});

	it('opens the stream with the Range for a stale If-None-Match', async () => {
		// Like the real checkRange, which normalizes the range in place
		checkRange.mockImplementation((range, size) => {
			expect(range).toEqual({ end: 5 });
			expect(size).toBe(7);
			Object.assign(range, { start: 2, end: 6 });
		});

		getStream.mockImplementation(async () => Readable.from(['ntent']));

		const response = await request(app)
			.get(`/assets/${FILE_ID}`)
			.set('If-None-Match', 'W/"stale"')
			.set('Range', 'bytes=-5');

		expect(response.statusCode).toBe(206);
		expect(response.headers['content-range']).toBe('bytes 2-6/7');
		expect(getStream).toHaveBeenCalledWith(file, file.filename_disk, { start: 2, end: 6 });
	});

	it('answers a HEAD with a Range with the headers of the matching GET, without opening the stream', async () => {
		// Like the real checkRange, which normalizes the range in place
		checkRange.mockImplementation((range, size) => {
			expect(range).toEqual({ end: 5 });
			expect(size).toBe(7);
			Object.assign(range, { start: 2, end: 6 });
		});

		const response = await request(app).head(`/assets/${FILE_ID}`).set('Range', 'bytes=-5');

		expect(response.statusCode).toBe(206);
		expect(response.headers['content-range']).toBe('bytes 2-6/7');
		expect(response.headers['content-length']).toBe('5');
		expect(getStream).not.toHaveBeenCalled();
	});

	it('answers a HEAD with an unsatisfiable Range with a 416', async () => {
		checkRange.mockImplementation((range) => {
			throw new RangeNotSatisfiableException(range);
		});

		const response = await request(app).head(`/assets/${FILE_ID}`).set('Range', 'bytes=500-');

		expect(response.statusCode).toBe(416);
		expect(getStream).not.toHaveBeenCalled();
	});

	it('sends the content with a new ETag when the file is replaced', async () => {
		const { etag } = await getValidators();
		const replaced = { ...file, modified_on: '2026-02-01T00:00:00.000Z', filesize: 8 };

		getAssetInfo.mockResolvedValue({
			file: replaced,
			filename: file.filename_disk,
			stat: { size: 8, modified: storedOn },
		});

		getStream.mockImplementation(async () => Readable.from(['replaced']));

		const response = await request(app).get(`/assets/${FILE_ID}`).set('If-None-Match', etag);

		expect(response.statusCode).toBe(200);
		expect(response.headers['etag']).not.toBe(etag);
		expect(response.body.toString()).toBe('replaced');
	});

	it('sends the content when a replacement only changes the type, which selects the asset policy', async () => {
		const { etag } = await getValidators();
		const replaced = { ...file, type: 'application/pdf' };

		getAssetInfo.mockResolvedValue({
			file: replaced,
			filename: file.filename_disk,
			stat: { size: 7, modified: storedOn },
		});

		const response = await request(app).get(`/assets/${FILE_ID}`).set('If-None-Match', etag);

		expect(response.statusCode).toBe(200);
		expect(response.headers['etag']).not.toBe(etag);
		expect(response.headers['content-security-policy']).not.toContain('sandbox');
	});

	it('sends the content when the stored file changed without the row, as while a replacement is written', async () => {
		const { etag } = await getValidators();
		const replacedOn = new Date('2026-01-01T00:00:00.500Z');
		getAssetInfo.mockResolvedValue({ file, filename: file.filename_disk, stat: { size: 7, modified: replacedOn } });
		getStream.mockImplementation(async () => Readable.from(['written']));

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

	it('streams the file it revalidated for a stale If-None-Match, without resolving it again', async () => {
		const response = await request(app).get(`/assets/${FILE_ID}`).set('If-None-Match', 'W/"stale"');

		expect(response.statusCode).toBe(200);
		expect(response.body.toString()).toBe('content');
		expect(getAssetInfo).toHaveBeenCalledOnce();
		expect(getStream).toHaveBeenCalledWith(file, file.filename_disk, undefined);
	});

	it('leaves the shared system presets untouched', async () => {
		const presets = structuredClone(SYSTEM_ASSET_ALLOW_LIST);

		const first = await request(app).get(`/assets/${FILE_ID}?key=system-small-cover`).set('Accept', 'image/webp');
		const second = await request(app).get(`/assets/${FILE_ID}?key=system-small-cover`).set('Accept', 'image/webp');

		expect(second.headers['etag']).toBe(first.headers['etag']);
		expect(SYSTEM_ASSET_ALLOW_LIST).toEqual(presets);
	});

	it('negotiates the format of a system preset on every request', async () => {
		await request(app).get(`/assets/${FILE_ID}?key=system-small-cover`).set('Accept', 'image/webp');

		const response = await request(app).get(`/assets/${FILE_ID}?key=system-small-cover`).set('Accept', 'image/jpeg');

		expect(getAssetInfo).toHaveBeenLastCalledWith(FILE_ID, expect.objectContaining({ format: 'jpg' }));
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
		expect(getStream).not.toHaveBeenCalled();
	});

	it('does not send Last-Modified for a preset, which can change under the same key', async () => {
		const response = await request(app).get(`/assets/${FILE_ID}?key=system-small-cover`);

		expect(response.statusCode).toBe(200);
		expect(response.headers['etag']).toMatch(/^W\/"[0-9a-f]+"$/);
		expect(response.headers['last-modified']).toBeUndefined();
	});

	it('keeps the same ETag whether the request is conditional or not', async () => {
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

	it('sends no validators when the asset stream cannot be opened after a stale revalidation', async () => {
		getStream.mockRejectedValue(new ForbiddenException());

		const response = await request(app).get(`/assets/${FILE_ID}`).set('If-None-Match', 'W/"stale"');

		expect(response.statusCode).toBe(403);
		expect(response.headers['etag']).toBeUndefined();
		expect(response.headers['last-modified']).toBeUndefined();
	});
});

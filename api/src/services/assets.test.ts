import type { Knex } from 'knex';
import { Readable } from 'node:stream';
import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RangeNotSatisfiableException } from '../exceptions/range-not-satisfiable.js';
import { getStorage } from '../storage/index.js';
import { AssetsService } from './assets.js';

vi.mock('../storage/index.js');
vi.mock('./authorization.js');

vi.mock('../env.js', () => {
	const env = {
		ASSETS_TRANSFORM_IMAGE_MAX_DIMENSION: 6000,
		ASSETS_TRANSFORM_MAX_CONCURRENT: 25,
		ASSETS_TRANSFORM_TIMEOUT: '7500ms',
		ASSETS_INVALID_IMAGE_SENSITIVITY_LEVEL: 'warning',
	};

	return { default: env, getEnv: () => env };
});

const FILE_ID = 'e536aa35-3a81-4fa9-b856-3780584d38d8';

const file = {
	id: FILE_ID,
	storage: 'local',
	filename_disk: 'original.png',
	type: 'image/png',
	filesize: 100,
	width: 100,
	height: 100,
	modified_on: '2026-01-01T00:00:00.000Z',
};

let storage: {
	read: ReturnType<typeof vi.fn>;
	exists: ReturnType<typeof vi.fn>;
	stat: ReturnType<typeof vi.fn>;
	write: ReturnType<typeof vi.fn>;
};

let service: AssetsService;

beforeEach(() => {
	storage = {
		read: vi.fn().mockResolvedValue(Readable.from(['content'])),
		exists: vi.fn().mockResolvedValue(true),
		stat: vi.fn().mockResolvedValue({ size: 100 }),
		write: vi.fn().mockResolvedValue(undefined),
	};

	vi.mocked(getStorage).mockResolvedValue({ location: () => storage } as any);

	const builder = {
		select: vi.fn(),
		from: vi.fn(),
		where: vi.fn(),
		first: vi
			.fn()
			.mockResolvedValueOnce({ project_logo: null, public_background: null, public_foreground: null })
			.mockResolvedValueOnce(file),
	};

	builder.select.mockReturnValue(builder);
	builder.from.mockReturnValue(builder);
	builder.where.mockReturnValue(builder);

	service = new AssetsService({
		knex: builder as unknown as Knex,
		accountability: { admin: true } as any,
		schema: { collections: {}, relations: [] },
	});
});

describe('AssetsService.getAsset', () => {
	it('rejects a malformed transformation before opening the storage stream', async () => {
		storage.exists.mockImplementation(async (filename: string) => filename === 'original.png');

		await expect(service.getAsset(FILE_ID, { height: 'XYZ' as any })).rejects.toThrow(/height/i);

		expect(storage.read).not.toHaveBeenCalled();
	});

	it('still opens the storage stream for a GET', async () => {
		const { stream } = await service.getAsset(FILE_ID, {});

		expect(storage.read).toHaveBeenCalledWith('original.png', undefined);
		expect(stream).toBeInstanceOf(Readable);
	});

	it('destroys the source stream when the transformation write fails', async () => {
		const source = new Readable({ read() {} });
		const destroy = vi.spyOn(source, 'destroy');

		storage.exists.mockImplementation(async (filename: string) => filename === 'original.png');
		storage.read.mockResolvedValue(source);
		storage.write.mockRejectedValue(new Error('write failed'));

		await expect(service.getAsset(FILE_ID, { width: 100 })).rejects.toThrow('write failed');

		expect(destroy).toHaveBeenCalled();
	});

	it.each([
		['width', { width: 20000 }],
		['height', { height: 20000 }],
		['transforms resize', { transforms: [['resize', 20000, 20000]] as any }],
		['transforms extend', { transforms: [['extend', 20000]] as any }],
	])('rejects an output larger than ASSETS_TRANSFORM_IMAGE_MAX_DIMENSION (%s)', async (_, transformation) => {
		storage.exists.mockImplementation(async (filename: string) => filename === 'original.png');

		await expect(service.getAsset(FILE_ID, transformation)).rejects.toThrow(/exceeds the maximum/);

		expect(storage.read).not.toHaveBeenCalled();
	});
});

describe('AssetsService.getAsset with trim', () => {
	beforeEach(() => {
		storage.exists.mockImplementation(async (filename: string) => filename === 'original.png');
	});

	it('caps a resize the trim could stretch past ASSETS_TRANSFORM_IMAGE_MAX_DIMENSION', async () => {
		const resize = vi.spyOn(sharp.prototype, 'resize');

		await service.getAsset(FILE_ID, { transforms: [['trim'], ['resize', { width: 6000 }]] as any });

		expect(resize).toHaveBeenCalledWith({ width: 6000, height: 6000, fit: 'inside' });

		resize.mockRestore();
	});

	it('caps a width query parameter combined with a trim', async () => {
		const resize = vi.spyOn(sharp.prototype, 'resize');

		await service.getAsset(FILE_ID, { width: 6000, transforms: [['trim']] as any });

		expect(resize).toHaveBeenCalledWith(expect.objectContaining({ width: 6000, height: 6000, fit: 'inside' }));

		resize.mockRestore();
	});

	it('rejects a resize with fit outside combined with a trim', async () => {
		await expect(
			service.getAsset(FILE_ID, { transforms: [['trim'], ['resize', { width: 50, fit: 'outside' }]] as any })
		).rejects.toThrow(/outside/);

		expect(storage.read).not.toHaveBeenCalled();
	});

	it('still checks a trimmed resize with both sides set', async () => {
		await expect(
			service.getAsset(FILE_ID, { transforms: [['trim'], ['resize', { width: 20000, height: 10 }]] as any })
		).rejects.toThrow(/exceeds the maximum/);

		expect(storage.read).not.toHaveBeenCalled();
	});
});

describe('AssetsService.getStream', () => {
	it('reads the tail of the file for a suffix range', async () => {
		await service.getStream(file as any, file.filename_disk, 100, { end: 40 });

		expect(storage.read).toHaveBeenCalledWith('original.png', { start: 60, end: 99 });
	});

	it('rejects a range past the end of the file before reading it', async () => {
		await expect(service.getStream(file as any, file.filename_disk, 100, { start: 100 })).rejects.toThrow(
			RangeNotSatisfiableException
		);

		expect(storage.read).not.toHaveBeenCalled();
	});
});

describe('AssetsService.getAsset with a range', () => {
	it('reads the whole source to generate a transformation', async () => {
		storage.exists.mockImplementation(async (filename: string) => filename === 'original.png');

		await service.getAsset(FILE_ID, { width: 50 }, { start: 10 });

		expect(storage.read).toHaveBeenNthCalledWith(1, 'original.png');
		expect(storage.read).toHaveBeenNthCalledWith(2, expect.stringMatching(/^original__/), { start: 10, end: 99 });
	});
});

describe('AssetsService.getAssetInfo', () => {
	it('returns the metadata without opening the storage stream', async () => {
		const info = await service.getAssetInfo(FILE_ID, {});

		expect(storage.read).not.toHaveBeenCalled();
		expect(info).toEqual({ file, filename: file.filename_disk, stat: { size: 100 } });
	});
});

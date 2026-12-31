import { afterEach, expect, test, vi } from 'vitest';

import logger from '../logger.js';
import { warnNodeVersion } from './warn-node-version.js';

vi.mock('../logger', () => ({
	default: {
		warn: vi.fn(),
	},
}));

afterEach(() => {
	vi.clearAllMocks();
});

test('does not warn before the announcement window', () => {
	warnNodeVersion('24.23.0', new Date('2027-11-30T23:59:59Z'));

	expect(logger.warn).not.toHaveBeenCalled();
});

test('warns on Node.js 24 from two months before the switch', () => {
	warnNodeVersion('24.23.0', new Date('2027-12-01T00:00:00Z'));

	expect(logger.warn).toHaveBeenCalledOnce();
	expect(vi.mocked(logger.warn).mock.calls[0]![0]).toContain('scheduled for 2028-01-31, d9 will require Node.js 26');
});

test('does not warn on Node.js 26', () => {
	warnNodeVersion('26.14.0', new Date('2027-12-15T00:00:00Z'));

	expect(logger.warn).not.toHaveBeenCalled();
});

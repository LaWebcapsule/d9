import { expect, test } from 'vitest';
import { databaseQuestions } from './questions.js';

test('rejects a file: URI as the SQLite database path, which the server would refuse', () => {
	const [filename] = databaseQuestions.sqlite3;
	const { validate } = filename!({ filepath: '/srv/d9' });

	expect(validate('file:data.db')).toBe('Enter the path of the database file, not a "file:" URI');
	expect(validate('/srv/d9/data.db')).toBe(true);
});

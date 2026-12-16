import type { Knex } from 'knex';
import { createRequire } from 'node:module';
import { parentPort, workerData } from 'node:worker_threads';

export type SQLiteRequest = { id: number; sql: string; bindings: (Knex.Value | bigint)[] };

export type SQLiteResponse =
	| { id: number; rows: Record<string, any>[] }
	| { id: number; changes: number; lastInsertRowid: number | bigint }
	| { id: number; error: { message: string; code?: string } };

const Database = createRequire(import.meta.url)('better-sqlite3');
const db = new Database(workerData.filename, workerData.options);

parentPort?.on('message', (request: SQLiteRequest | 'close') => {
	if (request === 'close') {
		db.close();
		parentPort?.close();
		return;
	}

	const { id, sql, bindings } = request;
	let response: SQLiteResponse;

	try {
		const statement = db.prepare(sql);

		if (statement.reader) {
			response = { id, rows: statement.all(bindings) };
		} else {
			const { changes, lastInsertRowid } = statement.run(bindings);
			response = { id, changes, lastInsertRowid };
		}
	} catch (error: any) {
		response = { id, error: { message: error.message, code: error.code } };
	}

	parentPort?.postMessage(response);
});

parentPort?.postMessage('ready');

import type { Knex } from 'knex';
import BetterSQLite3Dialect from 'knex/lib/dialects/better-sqlite3/index.js';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import type { SQLiteRequest, SQLiteResponse } from './sqlite-worker.js';

// From the sources (tests, `pnpm dev`), the worker is a .ts file that Node runs by stripping its types (Node 22.18+)
const workerUrl = new URL(`./sqlite-worker${extname(fileURLToPath(import.meta.url))}`, import.meta.url);

/**
 * A better-sqlite3 database opened in a worker thread: the driver is synchronous, so on the main thread each query
 * would block every request, which node-sqlite3 didn't do
 */
class Connection {
	#worker: Worker;
	#queries = new Map<number, { resolve: (response: SQLiteResponse) => void; reject: (error: Error) => void }>();
	#lastId = 0;
	open = true;

	static open(filename: string, options?: { nativeBinding?: string; readonly?: boolean }): Promise<Connection> {
		const worker = new Worker(workerUrl, { workerData: { filename, options } });

		return new Promise((resolve, reject) => {
			worker.once('message', () => resolve(new Connection(worker)));
			worker.once('error', reject);
		});
	}

	private constructor(worker: Worker) {
		this.#worker = worker;

		worker.on('message', (response: SQLiteResponse) => {
			const query = this.#queries.get(response.id);
			this.#queries.delete(response.id);
			query?.resolve(response);
		});

		worker.on('error', (error) => this.#rejectAll(error));

		worker.on('exit', () => {
			this.open = false;
			this.#rejectAll(new Error('The SQLite worker exited'));
		});
	}

	query(sql: string, bindings: SQLiteRequest['bindings']) {
		const id = ++this.#lastId;

		return new Promise<Exclude<SQLiteResponse, { error: unknown }>>((resolve, reject) => {
			// A message posted to an exited worker is dropped and would never be answered
			if (!this.open) return reject(new Error('The SQLite worker exited'));

			this.#queries.set(id, {
				resolve: (response) =>
					'error' in response
						? reject(Object.assign(new Error(response.error.message), response.error))
						: resolve(response),
				reject,
			});

			this.#worker.postMessage({ id, sql, bindings } satisfies SQLiteRequest);
		});
	}

	pragma(source: string) {
		return this.query(`PRAGMA ${source}`, []);
	}

	close() {
		if (!this.open) return Promise.resolve();

		return new Promise<void>((resolve) => {
			this.#worker.once('exit', () => resolve());
			this.#worker.postMessage('close');
		});
	}

	#rejectAll(error: Error) {
		for (const { reject } of this.#queries.values()) reject(error);
		this.#queries.clear();
	}
}

class Client_BetterSQLite3 extends BetterSQLite3Dialect {
	override acquireRawConnection() {
		return Connection.open(this.connectionSettings.filename, this.connectionSettings.options);
	}

	override destroyRawConnection(connection: Connection) {
		return connection.close();
	}

	override async validateConnection(connection: Connection) {
		return connection.open;
	}

	override async _query(connection: Connection, obj: any) {
		if (!obj.sql) throw new Error('The query is empty');

		const response = await connection.query(obj.sql, this._formatBindings(obj.bindings));

		if ('rows' in response) {
			// Blobs come back from the worker as Uint8Array
			obj.response = response.rows.map((row) => {
				for (const [column, value] of Object.entries(row)) {
					if (value instanceof Uint8Array) row[column] = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
				}

				return row;
			});
		} else {
			obj.response = { changes: response.changes, lastInsertRowid: response.lastInsertRowid };
			obj.context = { lastID: response.lastInsertRowid, changes: response.changes };
		}

		return obj;
	}

	/**
	 * better-sqlite3 binds every JS number as a double, so an integer written to a TEXT column (the `item` of an a2o
	 * junction, activity, revisions…) would be stored as "41.0". Integers are bound as BigInt instead, at the driver
	 * call only: knex still sees plain numbers when it formats the SQL of a failed query.
	 */
	override _formatBindings(bindings?: readonly Knex.Value[]) {
		return super
			._formatBindings(bindings)
			.map((binding) => (typeof binding === 'number' && Number.isSafeInteger(binding) ? BigInt(binding) : binding));
	}
}

// node-sqlite3's open flags: better-sqlite3 has none, so `DB_FLAGS` is only validated
export const SQLITE3_FLAGS = [
	'OPEN_READONLY',
	'OPEN_READWRITE',
	'OPEN_CREATE',
	'OPEN_FULLMUTEX',
	'OPEN_URI',
	'OPEN_SHAREDCACHE',
	'OPEN_PRIVATECACHE',
];

// better-sqlite3 opens a `file:` URI as a plain path, so it would silently open another, empty database
export function isSQLiteUri(filename: string) {
	return filename.startsWith('file:');
}

/**
 * `DB_CLIENT=sqlite3` runs on better-sqlite3
 */
export function getKnexClient(client: string): string | typeof Knex.Client {
	return client === 'sqlite3' ? Client_BetterSQLite3 : client;
}

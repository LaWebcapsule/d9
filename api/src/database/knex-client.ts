import type { Knex } from 'knex';
import BetterSQLite3Dialect from 'knex/lib/dialects/better-sqlite3/index.js';

/**
 * better-sqlite3 binds every JS number as a double, so an integer written to a TEXT column (the `item` of an a2o
 * junction, activity, revisions…) would be stored as "41.0". Integers are bound as BigInt instead, at the driver call
 * only: knex still sees plain numbers when it formats the SQL of a failed query.
 */
class Client_BetterSQLite3 extends BetterSQLite3Dialect {
	override _formatBindings(bindings?: readonly Knex.Value[]) {
		return super
			._formatBindings(bindings)
			.map((binding) => (typeof binding === 'number' && Number.isSafeInteger(binding) ? BigInt(binding) : binding));
	}
}

/**
 * `DB_CLIENT=sqlite3` runs on better-sqlite3
 */
export function getKnexClient(client: string): string | typeof Knex.Client {
	return client === 'sqlite3' ? Client_BetterSQLite3 : client;
}

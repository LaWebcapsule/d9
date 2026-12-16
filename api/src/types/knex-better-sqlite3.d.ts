declare module 'knex/lib/dialects/better-sqlite3/index.js' {
	import { Knex } from 'knex';

	export default class Client_BetterSQLite3 extends Knex.Client {
		connectionSettings: { filename: string; options?: { nativeBinding?: string; readonly?: boolean } };
		_query(connection: any, obj: any): Promise<any>;
		_formatBindings(bindings?: readonly Knex.Value[]): (Knex.Value | bigint)[];
	}
}

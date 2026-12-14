import type { Accountability, FieldFilter, SchemaOverview } from '@wbce-d9/types';
import { stableStringify, validatePayload } from '@wbce-d9/utils';
import Joi from 'joi';
import type { Knex } from 'knex';
import { uniq } from 'lodash-es';
import { webcrypto } from 'node:crypto';
import { ConflictException } from '../exceptions/conflict.js';
import { ForbiddenException } from '../exceptions/forbidden.js';
import { InvalidPayloadException } from '../exceptions/invalid-payload.js';
import { ItemsService } from '../services/items.js';
import type { Item, PrimaryKey } from '../types/index.js';

/**
 * Condition for a single field: `_sha256` is the digest (see `sha256Digest` in @wbce-d9/utils) of the value the
 * client based its edits on, `_eq` the value itself as the API returns it
 */
export type OnlyIfCondition = { _sha256: string } | { _eq: unknown };

/**
 * Conditions the current field values have to meet for a mutation to be applied, by field
 */
export type OnlyIf = Record<string, OnlyIfCondition>;

/**
 * The conditions for a single item
 */
export type ItemConditions = { key: PrimaryKey; onlyIf: OnlyIf };

export type Conflict = {
	collection: string;
	/** `null` for a singleton that is gone */
	key: PrimaryKey | null;
	/** What the client tried to do with the item */
	action: 'update' | 'delete';
	/**
	 * `changed`: the field was changed by someone else, `unavailable`: the item doesn't exist anymore or the user
	 * isn't allowed to read it. The two can't be told apart, otherwise the API would tell which items exist.
	 */
	type: 'changed' | 'unavailable';
	field?: string;
	/** Current value of the field */
	current?: unknown;
};

/**
 * Reserved key for information about a mutation that isn't part of the item itself, currently only `onlyIf`
 */
export const META_KEY = '$__meta';

/**
 * Fields that are never returned as-is, so they can't be compared
 */
const UNCHECKED_SPECIALS = ['conceal', 'hash'];

const onlyIfSchema = Joi.object().pattern(
	Joi.string(),
	Joi.object({
		_sha256: Joi.string().pattern(/^[0-9a-f]{64}$/),
		_eq: Joi.any(),
	})
		.length(1)
		.required()
);

const metaSchema = Joi.object({ onlyIf: onlyIfSchema }).required();

/**
 * Same result as `sha256Digest` in @wbce-d9/utils, which the clients use, without blocking the event loop
 */
export async function sha256DigestAsync(value: unknown): Promise<string> {
	const digest = await webcrypto.subtle.digest('SHA-256', Buffer.from(stableStringify(value)));
	return Buffer.from(digest).toString('hex');
}

/**
 * Split the conditions off a mutation payload
 */
export function extractOnlyIf<T extends Partial<Item>>(data: T): { data: T; onlyIf: OnlyIf | null } {
	if (!data || typeof data !== 'object' || !(META_KEY in data)) return { data, onlyIf: null };

	const { [META_KEY]: meta, ...rest } = data;

	const { error } = metaSchema.validate(meta);

	if (error) {
		throw new InvalidPayloadException(
			`Invalid "${META_KEY}": ${error.message}. Conditions are objects of field names to a single "_sha256" or "_eq" operator.`
		);
	}

	return { data: rest as T, onlyIf: ((meta as { onlyIf?: OnlyIf }).onlyIf as OnlyIf | undefined) ?? null };
}

/**
 * Items to delete are primary keys, or objects of the primary key and the conditions for deleting the item:
 * `[9, { id: 12, $__meta: { onlyIf: {…} } }]`. Returns the keys, and the conditions of the items that have any.
 */
export function extractDeleteConditions(
	items: (PrimaryKey | Item)[],
	primaryKeyField: string
): { keys: PrimaryKey[]; conditions: ItemConditions[] } {
	const keys: PrimaryKey[] = [];
	const conditions: ItemConditions[] = [];

	for (const item of items) {
		if (typeof item !== 'object' || item === null) {
			keys.push(item);
			continue;
		}

		const { data, onlyIf } = extractOnlyIf(item);
		const key = data[primaryKeyField];

		if ((typeof key !== 'string' && typeof key !== 'number') || Object.keys(data).length !== 1) {
			throw new InvalidPayloadException(
				`Items to delete are primary keys, or objects of the primary key "${primaryKeyField}" and "${META_KEY}".`
			);
		}

		keys.push(key);
		if (onlyIf) conditions.push({ key, onlyIf });
	}

	return { keys, conditions };
}

type DetectConflictsOptions = {
	knex: Knex;
	schema: SchemaOverview;
	accountability: Accountability | null;
	collection: string;
	/**
	 * The items to check, with the conditions for each of them. A `null` key is an item that doesn't exist, eg. a
	 * singleton, reported as unavailable.
	 */
	items: { key: PrimaryKey | null; onlyIf: OnlyIf }[];
	action: 'update' | 'delete';
	emitEvents?: boolean | undefined;
};

/**
 * Check the conditions sent by the client against the current values in the database.
 * Has to be called inside the transaction that does the mutation: the rows are locked until the
 * transaction finishes, so nobody can change them between the check and the write.
 *
 * The values are read with the permissions and the read hooks of the user, so conditions on fields the user
 * isn't allowed to read are rejected. Items that can't be read are reported as `unavailable`, whether they
 * exist or not.
 */
export async function detectConflicts(options: DetectConflictsOptions): Promise<Conflict[]> {
	const { knex, schema, accountability, collection, items, action, emitEvents } = options;

	if (items.length === 0) return [];

	const primaryKeyField = schema.collections[collection]!.primary;
	const fields = uniq(items.flatMap((item) => Object.keys(item.onlyIf)));

	validateConditionFields(schema, accountability, collection, fields);

	const itemsService = new ItemsService(collection, { knex, schema, accountability });

	// A separate read after locking could return the values of an older snapshot (MySQL / MariaDB with
	// REPEATABLE READ), when the transaction already read something before, as is the case for nested items
	// Read even without any key, so the permissions are checked whether the item exists or not
	const rows = await itemsService.readMany(
		items.map((item) => item.key).filter((key): key is PrimaryKey => key !== null),
		// Oracle applies a limit by wrapping the query, which then can't lock rows anymore
		{ fields: fields.length > 0 ? fields : [primaryKeyField], limit: -1 },
		// The primary key isn't requested, but needed to tell the rows apart
		{ forUpdate: true, stripNonRequested: false, ...(emitEvents !== undefined && { emitEvents }) }
	);

	// Integer keys like "01" find the row with the key 1
	const isIntegerKey = ['integer', 'bigInteger'].includes(
		schema.collections[collection]!.fields[primaryKeyField]!.type
	);

	// Without leading zeros, as numbers could lose the precision of big integers
	const normalizeKey = (key: unknown) => (isIntegerKey ? String(key).replace(/^(-?)0+(?=\d)/, '$1') : String(key));
	const isSameKey = (a: unknown, b: unknown) => normalizeKey(a) === normalizeKey(b);

	const conflicts: Conflict[] = [];

	for (const { key, onlyIf } of items) {
		const row = key === null ? undefined : rows.find((row) => isSameKey(row[primaryKeyField], key));

		if (!row) {
			conflicts.push({ collection, key, action, type: 'unavailable' });
			continue;
		}

		// Eg. removed by a read hook: the condition can't be checked, a missing value would be compared as `null`
		if (Object.keys(onlyIf).some((field) => !Object.hasOwn(row, field))) {
			throw new ForbiddenException();
		}

		for (const field of await getUnmetConditions(row, onlyIf)) {
			conflicts.push({ collection, key, action, type: 'changed', field, current: row[field] });
		}
	}

	return conflicts;
}

/**
 * The keys without the items that are reported as unavailable
 */
export function withoutUnavailable(keys: PrimaryKey[], conflicts: Conflict[]): PrimaryKey[] {
	const unavailable = new Set(
		conflicts.filter((conflict) => conflict.type === 'unavailable').map((conflict) => String(conflict.key))
	);

	return keys.filter((key) => !unavailable.has(String(key)));
}

/**
 * A save with conflicts is rolled back whatever else fails afterwards, eg. a write that violates a constraint
 * because of what someone else changed. The conflicts are what the client can resolve.
 */
export function withConflictsFirst(error: unknown, conflicts: Conflict[]): unknown {
	if (conflicts.length === 0 || error instanceof ConflictException) return error;

	// Users who aren't allowed to make the change learn that first, as without conditions
	if (error instanceof ForbiddenException) return error;
	return new ConflictException(conflicts);
}

/**
 * Whether an item is reported as unavailable
 */
export function isUnavailable(conflicts: Conflict[] | undefined, collection: string, key: PrimaryKey): boolean {
	return !!conflicts?.some(
		(conflict) =>
			conflict.type === 'unavailable' && conflict.collection === collection && String(conflict.key) === String(key)
	);
}

/**
 * Only fields that are returned as they are stored can be compared. Users who aren't allowed to read a field get
 * the same error for unknown fields, so the errors don't tell which fields exist or which ones are sensitive.
 */
export function validateConditionFields(
	schema: SchemaOverview,
	accountability: Accountability | null,
	collection: string,
	fields: string[]
) {
	const collectionInfo = schema.collections[collection]!;

	if (accountability && accountability.admin !== true) {
		const permission = accountability.permissions?.find(
			(permission) => permission.action === 'read' && permission.collection === collection
		);

		if (!permission) throw new ForbiddenException();

		const allowedFields = permission.fields ?? [];

		for (const field of fields) {
			if (!collectionInfo.fields[field]) throw new ForbiddenException();
			if (!allowedFields.includes('*') && !allowedFields.includes(field)) throw new ForbiddenException();
		}
	}

	for (const field of fields) {
		const fieldInfo = collectionInfo.fields[field];

		if (!fieldInfo) {
			throw new InvalidPayloadException(`Invalid "${META_KEY}": field "${field}" doesn't exist in "${collection}".`);
		}

		if (fieldInfo.alias || fieldInfo.special?.some((special) => UNCHECKED_SPECIALS.includes(special))) {
			throw new InvalidPayloadException(`Invalid "${META_KEY}": field "${field}" can't be compared.`);
		}
	}
}

/**
 * Validate the current values against the conditions, the same way permission rules are validated
 * against a payload. Returns the fields with a condition that isn't met.
 */
async function getUnmetConditions(row: Item, onlyIf: OnlyIf): Promise<string[]> {
	const fields = Object.keys(onlyIf);

	if (fields.length === 0) return [];

	const digests: Record<string, string> = {};
	const rules: FieldFilter[] = [];

	for (const field of fields) {
		const condition = onlyIf[field]!;

		// Plain values are compared by their digest too: the `_eq` of filter rules treats '5' and 5 as equal and
		// doesn't support arrays
		const expected = '_sha256' in condition ? condition._sha256 : await sha256DigestAsync(condition._eq);

		digests[field] = await sha256DigestAsync(row[field]);
		rules.push({ [field]: { _eq: expected } });
	}

	const errors = validatePayload({ _and: rules }, digests, { requireAll: true });

	return errors.flatMap((error) => error.details.map((detail) => String(detail.path[0])));
}

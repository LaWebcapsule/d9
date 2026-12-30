---
description: REST and GraphQL API documentation to access and manage Items in d9.
readTime: 5 min read
pageClass: page-reference
---

# Accessing Items

> Items are individual pieces of data in your database. They can be anything, from articles, to IoT status checks.
> [Learn more about Items](/getting-started/glossary#items).

---

## The Item Object

Items don't have a predefined schema. The format depends completely on how you configured your collections and fields in
d9. For the sake of documentation, we'll use a fictional articles collection with the following fields: `id`, `status`,
`title`, `body`, `featured_image`, and `author`.

::: tip Relational Data

Please see [Relational Data](/reference/introduction#relational-data) and [Field Parameters](/reference/query#fields) to
learn more.

:::

```json
{
	"id": 1,
	"status": "published",
	"title": "Hello, world!",
	"body": "This is my first article",
	"featured_image": "768eabec-3c54-4110-a6bb-64b548116661",
	"author": "0bc7b36a-9ba9-4ce0-83f0-0a526f354e07"
}
```

---

## Get Items

List all items that exist in d9.

### Query Parameters

Supports all [global query parameters](/reference/query).

::: tip Relational Data

The [Field Parameter](/reference/query#fields) is required to return nested relational data.

:::

### Returns

An array of up to [limit](/reference/query#limit) [item objects](#the-item-object). If no items are available, data will
be an empty array.

#### Singleton

If your collection is a singleton, this endpoint will return the item. If the item doesn't exist in the database, the
default values will be returned.

### REST API

```
GET /items/:collection
SEARCH /items/:collection
```

[Learn more about SEARCH ->](/reference/introduction#search-http-method)

##### Example

```
GET /items/articles
```

### GraphQL

```
POST /graphql
```

```graphql
type Query {
	<collection>: [<collection>]
}
```

##### Example

```graphql
query {
	articles {
		id
		title
		author {
			first_name
		}
	}
}
```

---

## Get Item by ID

Get an item that exists in d9.

### Query Parameters

Supports all [global query parameters](/reference/query).

### Returns

Returns an [item object](#the-item-object) if a valid primary key was provided.

### REST API

```
GET /items/:collection/:id
```

##### Example

```
GET /items/articles/15
```

### GraphQL

```
POST /graphql
```

```graphql
type Query {
	<collection>_by_id(id: ID!): <collection>
}
```

##### Example

```graphql
query {
	articles_by_id(id: 15) {
		id
		title
	}
}
```

---

## Create an Item

Create a new item in the given collection.

### Query Parameters

Supports all [global query parameters](/reference/query).

### Request Body

An array of partial [item objects](#the-item-object).

::: tip Relational Data

Relational data needs to be correctly nested to add new items successfully. Check out the
[relational data section](/reference/introduction#relational-data) for more information.

:::

### Returns

Returns the [item objects](#the-item-object) of the item that were created.

### REST API

```
POST /items/:collection
```

##### Example

```
POST /items/articles
```

```json
{
	"title": "Hello world!",
	"body": "This is our first article"
}
```

### GraphQL

```
POST /graphql
```

```graphql
type Mutation {
	create_<collection>_item(data: create_<collection>_input): <collection>
}
```

##### Example

```graphql
mutation {
	create_articles_item(data: { title: "Hello world!", body: "This is our first article" }) {
		id
		title
	}
}
```

---

## Create Multiple Items

Create new items in the given collection.

### Query Parameters

Supports all [global query parameters](/reference/query).

### Request Body

An array of partial [item objects](#the-item-object).

### Returns

Returns the [item objects](#the-item-object) of the item that were created.

### REST API

```
POST /items/:collection
```

##### Example

```
POST /items/articles
```

```json
[
	{
		"title": "Hello world!",
		"body": "This is our first article"
	},
	{
		"title": "Hello again, world!",
		"body": "This is our second article"
	}
]
```

### GraphQL

```
POST /graphql
```

```graphql
type Mutation {
	create_<collection>_items(data: [create_<collection>_input]): [<collection>]
}
```

##### Example

```graphql
mutation {
	create_articles_items(
		data: [
			{ title: "Hello world!", body: "This is our first article" }
			{ title: "Hello again, world!", body: "This is our second article" }
		]
	) {
		id
		title
	}
}
```

---

## Update an Item

Update an existing item.

### Query Parameters

Supports all [global query parameters](/reference/query).

### Request Body

A partial [item object](#the-item-object).

### Returns

Returns the [item object](#the-item-object) of the item that was updated.

### REST API

```
PATCH /items/:collection/:id
```

##### Example

```
PATCH /items/articles/15
```

```json
{
	"title": "An updated title"
}
```

### GraphQL

```
POST /graphql
```

```graphql
type Mutation {
	update_<collection>_item(id: ID!, data: update_<collection>_input!): <collection>
}
```

##### Example

```graphql
mutation {
	update_articles_item(id: 15, data: { title: "An updated title" }) {
		id
		title
	}
}
```

### Detecting Conflicting Changes

To make sure an update doesn't overwrite changes someone else saved in the meantime, add `onlyIf` to the reserved
`$__meta` key of the request body: the conditions the current values have to meet for the update to be saved, by field.
Each condition has one of these operators:

- `_eq`: the value the changes are based on, as the API returns it. Values are compared exactly, including their type
  (`5` is not `"5"`). Many-to-one fields are compared as the foreign key.
- `_sha256`: the SHA-256 hex digest of the value the changes are based on, to keep the request small for large values.
  The digest is taken of the JSON of the value without whitespace, with the object keys sorted by their UTF-16 code
  units at every level, also integer-like keys (`{"10":"a","2":"b"}`). `undefined` is `null`, dates are ISO strings. See
  `sha256Digest()` in `@wbce-d9/utils`.

```json
{
	"title": "An updated title",
	"$__meta": {
		"onlyIf": {
			"title": { "_sha256": "<digest of the title as it was loaded>" },
			"date_updated": { "_eq": "2026-11-23T10:00:00.000Z" }
		}
	}
}
```

System fields like `date_updated` can be checked too, for example to make sure none of the item's own fields changed
since it was loaded. It doesn't change when only nested items, like translations, are changed, so add conditions to the
nested items you need to protect. An empty `onlyIf: {}` only checks that the item still exists, for example when only
nested items are changed. Conditions on fields you're not allowed to read, or that don't exist, are rejected with `403`.
Conditions on alias fields, and concealed or hashed fields are rejected with `400`, as these fields can't be compared.
Admins get a `400` for fields that don't exist too.

`$__meta.onlyIf` also works in nested items, for example in the `update` items of a translations field or a nested
many-to-one item. To check items before deleting them, pass an object of the primary key and `$__meta` instead of the
primary key in the nested `delete` list. Plain primary keys are deleted without a check:

```json
{
	"translations": {
		"create": [],
		"update": [{ "id": 7, "body": "Updated text", "$__meta": { "onlyIf": { "body": { "_sha256": "<digest>" } } } }],
		"delete": [8, { "id": 9, "$__meta": { "onlyIf": { "body": { "_sha256": "<digest>" } } } }]
	}
}
```

If any of the conditions isn't met, or an item with conditions can't be found, nothing is saved and the API responds
with `409` and the error code `CONFLICT`. `extensions.conflicts` lists every conflict: `changed` with the field and its
current value, or `unavailable` when the item doesn't exist anymore or you're not allowed to read it. Fields without a
condition are not checked. Without conditions, the last update wins.

```json
{
	"errors": [
		{
			"message": "The item has been changed by someone else in the meantime. Review the changes and try again.",
			"extensions": {
				"code": "CONFLICT",
				"conflicts": [
					{
						"collection": "articles",
						"key": 15,
						"action": "update",
						"type": "changed",
						"field": "title",
						"current": "A title someone else saved"
					},
					{
						"collection": "articles_translations",
						"key": 9,
						"action": "delete",
						"type": "unavailable"
					}
				]
			}
		}
	]
}
```

::: tip Permissions

- The current values are read with your permissions and read hooks. A condition on a field you're not allowed to read is
  rejected with `403`, it can't be used to guess the value.
- Items that were deleted and items you're not allowed to read are both reported as `unavailable`, the API doesn't tell
  them apart. To find out whether an item was deleted, read the `delete` activity of the item, if you're allowed to.

:::

::: tip Limitations

- Conditions are only supported by the REST API. GraphQL can't send `$__meta`.
- Creating items ignores the conditions. Deleting items through `DELETE /items/:collection` doesn't support them yet,
  only the nested `delete` list does.
- The Data Studio only sends conditions when the experimental feature `app_conflict` is enabled with
  [`D9_EXPERIMENTAL`](/self-hosted/config-options#experimental-features), on the item page of the Content module,
  including the items edited in its relational interfaces. Other pages, like users, files, roles, settings and batch
  editing, save without conditions, so the last save wins there.
- On Oracle, changes to nested items can already be saved when the API responds with `409`, as nested transactions
  aren't rolled back there. Check the current item before saving again.

:::

::: tip Hooks and Flows

`$__meta` of the item itself is removed before filter hooks run. The `$__meta` of nested items and nested changes is
still part of the payload that hooks and Flows receive.

- The conditions are compared with the values as read hooks return them. Changes a read hook hides, for example by
  returning the same value for different stored values, can't be detected.
- Filter hooks run before the conditions are checked. What they do outside of the update itself, like writing to other
  tables or calling other services, isn't undone when the API responds with `409`.

:::

---

## Update Multiple Items

Update multiple items at the same time.

### Query Parameters

Supports all [global query parameters](/reference/query).

### Request Body

Object containing `data` for the values to set, and either `keys` or `query` to select what items to update.

### Returns

Returns the [item objects](#the-item-object) for the updated items.

#### Singleton

If your collection is a singleton, this endpoint will act the same as the [Update an Item](#update-an-item) endpoint.

### REST API

```
PATCH /items/:collection
```

##### Example

```
PATCH /items/articles
```

```json
{
	"keys": [1, 2],
	"data": {
		"status": "published"
	}
}
```

### GraphQL

```
POST /graphql
```

```graphql
type Mutation {
	update_<collection>_items(ids: [ID!]!, data: [update_<collection>_input]): [<collection>]
}
```

##### Example

```graphql
mutation {
	update_articles_items(ids: [1, 2], data: { status: "published" }) {
		id
		status
	}
}
```

---

## Delete an Item

Delete an existing item.

### Returns

Empty body.

### REST API

```
DELETE /items/:collection/:id
```

##### Example

```
DELETE /items/articles/15
```

### GraphQL

```
POST /graphql
```

```graphql
type Mutation {
	delete_<collection>_item(id: ID!): delete_one
}
```

##### Example

```graphql
mutation {
	delete_articles_item(id: 15) {
		id
	}
}
```

---

## Delete Multiple Items

Delete multiple existing items.

### Request Body

An array of item primary keys.

### Returns

Empty body.

### REST API

```
DELETE /items/:collection
```

##### Example

```
DELETE /items/articles
```

```json
[15, 16, 21]
```

### GraphQL

```
POST /graphql
```

```graphql
type Mutation {
	delete_<collection>_items(ids: [ID!]!): delete_many
}
```

##### Example

```graphql
mutation {
	delete_articles_items(ids: [15, 16, 21]) {
		ids
	}
}
```

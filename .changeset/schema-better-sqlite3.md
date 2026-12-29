---
'@wbce-d9/schema': patch
---

`createInspector()` supports knex's `better-sqlite3` client, and the SQLite inspector no longer uses a double-quoted
string literal, which SQLite builds without the double-quoted string compatibility (such as better-sqlite3's) rejected
with `no such column`.

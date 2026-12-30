---
'@wbce-d9/app': minor
'@wbce-d9/api': minor
'@wbce-d9/utils': minor
---

Added edit conflict detection, so saving an item no longer silently overwrites changes another user saved in the
meantime. In the app it is experimental and disabled by default: set `D9_EXPERIMENTAL=app_conflict` to enable it. Update
payloads can contain `$__meta.onlyIf`, conditions with the values (`_eq`) or SHA-256 digests (`_sha256`, see
`sha256Digest` from `@wbce-d9/utils`) of the values the changes are based on, also in nested items, and items in nested
`delete` lists can be objects of the primary key and `$__meta`. The current values are read with the user's permissions
and read hooks, conditions on fields that can't be read are rejected. When a condition isn't met, or an item with
conditions is unavailable (deleted or not readable), the save is rolled back (except on Oracle for nested items, and
what filter hooks do outside of the update) and the API responds with `409 CONFLICT` and the list of conflicts. When
enabled, the item page of the Content module sends these conditions for the item and the items edited in its relational
interfaces (including translations), and shows the conflicting versions to choose from. Other pages and extensions save
without conditions, as before. Items with `$__meta`, even `onlyIf: {}` (sent when only nested items changed), are read
with the read hooks and locked. Requests without conditions behave as before. Added the `forUpdate` option to reads of
the `ItemsService`, which locks the read rows until the transaction the service uses finishes (not on SQLite and
Redshift). "Save as Copy" no longer keeps loading forever when the item can't be read.

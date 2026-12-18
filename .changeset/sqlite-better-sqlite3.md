---
'@wbce-d9/api': minor
---

security: `DB_CLIENT=sqlite3` now runs on better-sqlite3 13.2.0 instead of the unmaintained sqlite3 5.1.6, whose install
chain pulled tar 7 (GHSA-343g-5v7x-x325 / CVE-2026-140118, GHSA-5qxq-cgm8-6j7r / CVE-2026-140119, GHSA-9239-v992-p74f /
CVE-2026-140229, GHSA-xm6h-2993-3ch9 / CVE-2026-140230, GHSA-9hmx-4f52-v64x / CVE-2026-140231, GHSA-wpwg-r92p-fjjh /
CVE-2026-140234, GHSA-rgjp-p5j7-w36x / CVE-2026-140235, GHSA-qv2w-fc3h-pm27 / CVE-2026-140236, GHSA-p96f-8xj2-g85p /
CVE-2026-140237, GHSA-mpg7-vg3p-wc3m / CVE-2026-140238, GHSA-ffhw-4r4q-5cwv / CVE-2026-140239, GHSA-7c32-79xj-j3jp /
CVE-2026-140240, GHSA-72fp-85cc-g945 / CVE-2026-140241, GHSA-mhqm-9wj8-w7r4 / CVE-2026-140244, GHSA-jmj2-9c5q-vw73 /
CVE-2026-140245, GHSA-hqgx-p3r3-2cfg / CVE-2026-140246, GHSA-gvrf-jx37-rjv5 / CVE-2026-140247, GHSA-6wwr-g865-f46r /
CVE-2026-140248, GHSA-4pf9-5fpx-xmr6 / CVE-2026-140249, GHSA-3wwj-8j6r-q339 / CVE-2026-140250, GHSA-98v3-7xjr-fg83 /
CVE-2026-140251, GHSA-25mm-r35j-6hgm / CVE-2026-140252). `DB_CLIENT` keeps the `sqlite3` value, and existing database
files open and migrate with the new driver.

## Breaking changes

- Double-quoted text is always an identifier, no longer a string when it names no column: a view or trigger that relies
  on this (`SELECT "active" AS status` with no `active` column) fails with `no such column` when used, as does such raw
  SQL in extensions and flows. Before upgrading, list them with
  `SELECT type, name, sql FROM sqlite_master WHERE type IN ('view', 'trigger')` and single-quote those strings.
- `DB_FILENAME` must be a plain path: a `file:` URI is opened as a file of that name. `DB_FLAGS` is ignored.
- Extensions see a knex client class in `knex.client.config.client` instead of `'sqlite3'`, and the raw connection is a
  better-sqlite3 `Database`, whose API is synchronous. `knex.client.dialect` is still `sqlite3`.

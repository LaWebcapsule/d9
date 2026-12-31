# @wbce-d9/schema

## 10.0.3

### Patch Changes

- [#562](https://github.com/LaWebcapsule/d9/pull/562)
  [`400dc35`](https://github.com/LaWebcapsule/d9/commit/400dc35524c10971bfffbbe4b796de486bd4ee1c) - security:
  `createInspector()` supports knex's `better-sqlite3` client, and the SQLite inspector no longer uses a double-quoted
  (GHSA-343g-5v7x-x325, CVE-2026-140118, GHSA-5qxq-cgm8-6j7r, CVE-2026-140119, GHSA-9239-v992-p74f, CVE-2026-140229,
  GHSA-xm6h-2993-3ch9, CVE-2026-140230, GHSA-9hmx-4f52-v64x, CVE-2026-140231, GHSA-wpwg-r92p-fjjh, CVE-2026-140234,
  GHSA-rgjp-p5j7-w36x, CVE-2026-140235, GHSA-qv2w-fc3h-pm27, CVE-2026-140236, GHSA-p96f-8xj2-g85p, CVE-2026-140237,
  GHSA-mpg7-vg3p-wc3m, CVE-2026-140238, GHSA-ffhw-4r4q-5cwv, CVE-2026-140239, GHSA-7c32-79xj-j3jp, CVE-2026-140240,
  GHSA-72fp-85cc-g945, CVE-2026-140241, GHSA-mhqm-9wj8-w7r4, CVE-2026-140244, GHSA-jmj2-9c5q-vw73, CVE-2026-140245,
  GHSA-hqgx-p3r3-2cfg, CVE-2026-140246, GHSA-gvrf-jx37-rjv5, CVE-2026-140247, GHSA-6wwr-g865-f46r, CVE-2026-140248,
  GHSA-4pf9-5fpx-xmr6, CVE-2026-140249, GHSA-3wwj-8j6r-q339, CVE-2026-140250, GHSA-98v3-7xjr-fg83, CVE-2026-140251,
  GHSA-25mm-r35j-6hgm, CVE-2026-140252) string literal, which SQLite builds without the double-quoted string
  compatibility (such as better-sqlite3's) rejected with `no such column`.

## 10.0.2

### Patch Changes

- [#520](https://github.com/LaWebcapsule/d9/pull/520)
  [`9ecf689`](https://github.com/LaWebcapsule/d9/commit/9ecf689f95395929c42461d7a0570e514405bde1) - Fixed the Postgres
  schema overview crashing when a table or column is dropped while the schema is being read.

## 10.0.1

### Patch Changes

- [#506](https://github.com/LaWebcapsule/d9/pull/506)
  [`b25f94e`](https://github.com/LaWebcapsule/d9/commit/b25f94e0f539179e93b487704b166b7f0e51fe86) - Built with
  TypeScript 5.9: `primary()` of the CockroachDB, Oracle and MSSQL schema inspectors is now typed as returning
  `string | null`, as it returns `null` when there is no primary key, and `optionToObject` is typed
  `(option: T | string) => T`

## 10.0.0

### Major Changes

- a561d87: Migrate to Node.js 22 runtime

## 9.26.4

### Patch Changes

- b59e970: npm security updates

## 9.26.3

### Patch Changes

- f1b4684: change package organization

## 9.26.2

### Patch Changes

- 973f4bb: update packages

## 9.26.1

### Patch Changes

- 9e4a63a: @directus9

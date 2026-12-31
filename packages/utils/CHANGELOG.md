# @wbce-d9/utils

## 10.0.8

### Patch Changes

- [#577](https://github.com/LaWebcapsule/d9/pull/577)
  [`f853788`](https://github.com/LaWebcapsule/d9/commit/f853788aa3e5b4848c015213c172f5a5bc362b99) - security: "Ends
  with" validation rules no longer block the API when they are checked against a long value (GHSA-vxm6-54v8-hq4c).

## 10.0.7

### Patch Changes

- [#521](https://github.com/LaWebcapsule/d9/pull/521)
  [`de0b57b`](https://github.com/LaWebcapsule/d9/commit/de0b57b5202996b601730b3e48358666afefec1a) - Expose
  case-insensitive variants of `_starts_with` and `_ends_with` filter operators

- [#521](https://github.com/LaWebcapsule/d9/pull/521)
  [`de0b57b`](https://github.com/LaWebcapsule/d9/commit/de0b57b5202996b601730b3e48358666afefec1a) - String fields now
  accept the case-insensitive `ieq` filter operator in REST and GraphQL, the filter builder offers it, and validation
  rules using it are enforced.

## 10.0.6

### Patch Changes

- [#501](https://github.com/LaWebcapsule/d9/pull/501)
  [`8a9c8dc`](https://github.com/LaWebcapsule/d9/commit/8a9c8dca1c5c315468b1963b428d1ba923f8c438) - security: bump joi
  to 18.3.2 (GHSA-4528-x5fx-h6hg / CVE-2026-118772)

- [#506](https://github.com/LaWebcapsule/d9/pull/506)
  [`b25f94e`](https://github.com/LaWebcapsule/d9/commit/b25f94e0f539179e93b487704b166b7f0e51fe86) - Built with
  TypeScript 5.9: `primary()` of the CockroachDB, Oracle and MSSQL schema inspectors is now typed as returning
  `string | null`, as it returns `null` when there is no primary key, and `optionToObject` is typed
  `(option: T | string) => T`
- Updated dependencies
  [[`36e451f`](https://github.com/LaWebcapsule/d9/commit/36e451f3bfaf23e7125fc08fabad44af63801bd2)]:
  - @wbce-d9/constants@10.0.1

## 10.0.5

### Patch Changes

- [#456](https://github.com/LaWebcapsule/d9/pull/456)
  [`b7af94f`](https://github.com/LaWebcapsule/d9/commit/b7af94f7d1efcc7d8c7cd796a949eddf509a2c90) - security: upgrade
  Vue to 3.5.44 (GHSA-g2v6-rqmx-r4w6)

## 10.0.4

### Patch Changes

- [#416](https://github.com/LaWebcapsule/d9/pull/416)
  [`8a59add`](https://github.com/LaWebcapsule/d9/commit/8a59add5b9b0039cc77f0a00f0f6874a16531100) - security: `_in`
  validation rules with an empty list (e.g. `$CURRENT_USER.user_roles.role` for a user without roles) now
  (GHSA-hxgm-ghmv-xjjm, CVE-2024-39701) reject any value instead of accepting everything (GHSA-hxgm-ghmv-xjjm /
  CVE-2024-39701)

## 10.0.3

### Patch Changes

- b9776d5: security: fix audit alerts

## 10.0.2

### Patch Changes

- 01c493c: security: fix audit alerts (sanitize-html 2.17.7, nanoid 5.1.16, undici 7.29.0, dompurify 3.4.13 + transitive
  dependency overrides), and release the catalog bumps that were never published (joi 18.2.1, lodash-es 4.18.1, tmp
  0.2.7)

## 10.0.1

### Patch Changes

- 1f4d43f: Bump lodash-es from 4.17.21 to 4.17.23

## 10.0.0

### Major Changes

- a561d87: Migrate to Node.js 22 runtime

### Patch Changes

- Updated dependencies [a561d87]
  - @wbce-d9/constants@10.0.0
  - @wbce-d9/storage@10.0.0

## 9.29.3

### Patch Changes

- bdcd952: Security update change, manual and dependabot updates

## 9.29.2

### Patch Changes

- f907b36: Fix code scanning alerts

## 9.29.1

### Patch Changes

- Updated dependencies [af89302]
  - @wbce-d9/constants@9.28.0

## 9.29.0

### Minor Changes

- 91ab5d6: fix security vulnerabilies and authentification issues

### Patch Changes

- Updated dependencies [91ab5d6]
  - @wbce-d9/constants@9.27.0

## 9.28.1

### Patch Changes

- b59e970: npm security updates
- Updated dependencies [b59e970]
  - @wbce-d9/constants@9.26.4
  - @wbce-d9/storage@9.26.4

## 9.28.0

### Minor Changes

- 7c1b7c7: Fix M2M panel visualization for collections

## 9.27.0

### Minor Changes

- 9740cc5: FIX - Unify count behaviour on validate payloads

## 9.26.3

### Patch Changes

- f1b4684: change package organization
- Updated dependencies [f1b4684]
  - @wbce-d9/constants@9.26.3
  - @wbce-d9/storage@9.26.3

## 9.26.2

### Patch Changes

- 973f4bb: update packages
- Updated dependencies [973f4bb]
  - @wbce-d9/constants@9.26.2
  - @wbce-d9/storage@9.26.2

## 9.26.1

### Patch Changes

- 9e4a63a: @directus9
- Updated dependencies [9e4a63a]
  - @wbce-d9/constants@9.26.1
  - @wbce-d9/storage@9.26.1

# @wbce-d9/storage-driver-s3

## 10.0.10

### Patch Changes

- Updated dependencies
  [[`f853788`](https://github.com/LaWebcapsule/d9/commit/f853788aa3e5b4848c015213c172f5a5bc362b99)]:
  - @wbce-d9/utils@10.0.8

## 10.0.9

### Patch Changes

- [#558](https://github.com/LaWebcapsule/d9/pull/558)
  [`de76585`](https://github.com/LaWebcapsule/d9/commit/de765851b2272e423c0f4d64e67757178321855a) - security: bump
  @aws-sdk/client-sesv2, @aws-sdk/client-s3 and @aws-sdk/lib-storage to 3.1189.0, which no longer depend on
  fast-xml-parser (GHSA-7cfw-w2rf-f3jc / CVE-2026-141469, GHSA-474x-hrwr-fgx4 / CVE-2026-126066)

## 10.0.8

### Patch Changes

- Updated dependencies [[`de0b57b`](https://github.com/LaWebcapsule/d9/commit/de0b57b5202996b601730b3e48358666afefec1a),
  [`de0b57b`](https://github.com/LaWebcapsule/d9/commit/de0b57b5202996b601730b3e48358666afefec1a)]:
  - @wbce-d9/utils@10.0.7

## 10.0.7

### Patch Changes

- Updated dependencies [[`8a9c8dc`](https://github.com/LaWebcapsule/d9/commit/8a9c8dca1c5c315468b1963b428d1ba923f8c438),
  [`b25f94e`](https://github.com/LaWebcapsule/d9/commit/b25f94e0f539179e93b487704b166b7f0e51fe86)]:
  - @wbce-d9/utils@10.0.6

## 10.0.6

### Patch Changes

- [#475](https://github.com/LaWebcapsule/d9/pull/475)
  [`7914db7`](https://github.com/LaWebcapsule/d9/commit/7914db700b5134d019074a18b958480d5819e0fd) - security: add a
  metadata-only asset resolution for HEAD requests, only open the storage read stream once an image (CVE-2025-30350,
  GHSA-rv78-qqrq-73m5, CVE-2025-30225, GHSA-j8xj-7jff-46mx) transformation has been validated, and release per-read S3
  clients when their stream closes, preventing repeated requests from exhausting the S3 connections and making all
  assets unavailable (GHSA-rv78-qqrq-73m5, GHSA-j8xj-7jff-46mx)

## 10.0.5

### Patch Changes

- Updated dependencies
  [[`b7af94f`](https://github.com/LaWebcapsule/d9/commit/b7af94f7d1efcc7d8c7cd796a949eddf509a2c90)]:
  - @wbce-d9/utils@10.0.5

## 10.0.4

### Patch Changes

- Updated dependencies
  [[`8a59add`](https://github.com/LaWebcapsule/d9/commit/8a59add5b9b0039cc77f0a00f0f6874a16531100)]:
  - @wbce-d9/utils@10.0.4

## 10.0.3

### Patch Changes

- Updated dependencies [b9776d5]
  - @wbce-d9/utils@10.0.3

## 10.0.2

### Patch Changes

- Updated dependencies [01c493c]
  - @wbce-d9/utils@10.0.2

## 10.0.1

### Patch Changes

- Updated dependencies [1f4d43f]
  - @wbce-d9/utils@10.0.1

## 10.0.0

### Major Changes

- a561d87: Migrate to Node.js 22 runtime

### Patch Changes

- Updated dependencies [a561d87]
  - @wbce-d9/storage@10.0.0
  - @wbce-d9/utils@10.0.0

## 9.26.12

### Patch Changes

- bdcd952: Security update change, manual and dependabot updates
- Updated dependencies [bdcd952]
  - @wbce-d9/utils@9.29.3

## 9.26.11

### Patch Changes

- Updated dependencies [f907b36]
  - @wbce-d9/utils@9.29.2

## 9.26.10

### Patch Changes

- @wbce-d9/utils@9.29.1

## 9.26.9

### Patch Changes

- Updated dependencies [91ab5d6]
  - @wbce-d9/utils@9.29.0

## 9.26.8

### Patch Changes

- b59e970: npm security updates
- Updated dependencies [b59e970]
  - @wbce-d9/storage@9.26.4
  - @wbce-d9/utils@9.28.1

## 9.26.7

### Patch Changes

- Updated dependencies [7c1b7c7]
  - @wbce-d9/utils@9.28.0

## 9.26.6

### Patch Changes

- 5998365: update aws-sdk

## 9.26.5

### Patch Changes

- b2b739e: update aws-sdk

## 9.26.4

### Patch Changes

- Updated dependencies [9740cc5]
  - @wbce-d9/utils@9.27.0

## 9.26.3

### Patch Changes

- f1b4684: change package organization
- Updated dependencies [f1b4684]
  - @wbce-d9/storage@9.26.3
  - @wbce-d9/utils@9.26.3

## 9.26.2

### Patch Changes

- 973f4bb: update packages
- Updated dependencies [973f4bb]
  - @wbce-d9/storage@9.26.2
  - @wbce-d9/utils@9.26.2

## 9.26.1

### Patch Changes

- 9e4a63a: @directus9
- Updated dependencies [9e4a63a]
  - @wbce-d9/storage@9.26.1
  - @wbce-d9/utils@9.26.1

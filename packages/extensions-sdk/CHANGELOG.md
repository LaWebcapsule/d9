# @wbce-d9/extensions-sdk

## 10.2.3

### Patch Changes

- [#508](https://github.com/LaWebcapsule/d9/pull/508)
  [`19c05b9`](https://github.com/LaWebcapsule/d9/commit/19c05b9dc6558f2ea4b71caa38d5b18445148106) - TypeScript
  extensions are now scaffolded with `moduleResolution: "bundler"`, as `"node"` is no longer supported by TypeScript 7,
  which new extensions install

## 10.2.2

### Patch Changes

- Updated dependencies
  [[`f853788`](https://github.com/LaWebcapsule/d9/commit/f853788aa3e5b4848c015213c172f5a5bc362b99)]:
  - @wbce-d9/utils@10.0.8
  - @wbce-d9/composables@10.0.8
  - @wbce-d9/types@10.2.1

## 10.2.1

### Patch Changes

- [#536](https://github.com/LaWebcapsule/d9/pull/536)
  [`720d4b8`](https://github.com/LaWebcapsule/d9/commit/720d4b8900134ea389c9e69583e116ab43af40ad) - `engines.node`
  accepts Node.js 24 again (`^22 || ^24`), so you can check your project on Node.js 24 before d9 requires it without
  `engine-strict` blocking the install. isolated-vm is updated to 6.2.0.

## 10.2.0

### Minor Changes

- [#516](https://github.com/LaWebcapsule/d9/pull/516)
  [`36cf983`](https://github.com/LaWebcapsule/d9/commit/36cf983e698ff779529bc9f108c4317ed36175cf) - d9 will move to
  Node.js 24 in its next major release, scheduled for 2027-01-31, before Node.js 22 reaches its end of life. The API now
  logs a warning at startup on Node.js 22. `engines.node` is now `^22` in the API and the extensions SDK, so npm warns
  when installing on Node.js 24 or later. See
  [Supported Node.js Versions](https://d9.webcapsule.io/self-hosted/node-versions.html).

### Patch Changes

- Updated dependencies [[`de0b57b`](https://github.com/LaWebcapsule/d9/commit/de0b57b5202996b601730b3e48358666afefec1a),
  [`de0b57b`](https://github.com/LaWebcapsule/d9/commit/de0b57b5202996b601730b3e48358666afefec1a)]:
  - @wbce-d9/types@10.2.1
  - @wbce-d9/utils@10.0.7
  - @wbce-d9/composables@10.0.7

## 10.1.1

### Patch Changes

- [#505](https://github.com/LaWebcapsule/d9/pull/505)
  [`4147402`](https://github.com/LaWebcapsule/d9/commit/414740270e61613db8fd4f744d3129eacb150ef3) - security: replace
  unmaintained rollup-plugin-styles with rollup-plugin-styler 3.0.1 (drops vulnerable decode-uri-component,
  GHSA-qr28-fpjm-wq7f / GHSA-vcc3-ghjq-m6fr)
- Updated dependencies [[`8a9c8dc`](https://github.com/LaWebcapsule/d9/commit/8a9c8dca1c5c315468b1963b428d1ba923f8c438),
  [`da52f9f`](https://github.com/LaWebcapsule/d9/commit/da52f9fc57205bbb2e5594b6b3ab18d9ff240f62),
  [`b25f94e`](https://github.com/LaWebcapsule/d9/commit/b25f94e0f539179e93b487704b166b7f0e51fe86),
  [`36e451f`](https://github.com/LaWebcapsule/d9/commit/36e451f3bfaf23e7125fc08fabad44af63801bd2)]:
  - @wbce-d9/utils@10.0.6
  - @wbce-d9/types@10.2.0
  - @wbce-d9/constants@10.0.1
  - @wbce-d9/composables@10.0.6

## 10.1.0

### Minor Changes

- [#456](https://github.com/LaWebcapsule/d9/pull/456)
  [`b7af94f`](https://github.com/LaWebcapsule/d9/commit/b7af94f7d1efcc7d8c7cd796a949eddf509a2c90) - security: Upgrade
  Vue from 3.2 to 3.5. App extensions can now use the Vue 3.3 to 3.5 APIs (such as `defineModel` or `useTemplateRef`);
  an extension that uses them needs this version of the app.

### Patch Changes

- Updated dependencies
  [[`b7af94f`](https://github.com/LaWebcapsule/d9/commit/b7af94f7d1efcc7d8c7cd796a949eddf509a2c90)]:
  - @wbce-d9/utils@10.0.5
  - @wbce-d9/composables@10.0.5

## 10.0.5

### Patch Changes

- Updated dependencies
  [[`8a59add`](https://github.com/LaWebcapsule/d9/commit/8a59add5b9b0039cc77f0a00f0f6874a16531100)]:
  - @wbce-d9/utils@10.0.4
  - @wbce-d9/composables@10.0.4

## 10.0.4

### Patch Changes

- Updated dependencies [b9776d5]
  - @wbce-d9/utils@10.0.3
  - @wbce-d9/composables@10.0.3

## 10.0.3

### Patch Changes

- Updated dependencies [01c493c]
  - @wbce-d9/composables@10.0.2
  - @wbce-d9/utils@10.0.2

## 10.0.2

### Patch Changes

- Updated dependencies [1f4d43f]
  - @wbce-d9/composables@10.0.1
  - @wbce-d9/utils@10.0.1

## 10.0.1

### Patch Changes

- Updated dependencies [18cfe9c]
  - @wbce-d9/types@10.1.0
  - @wbce-d9/composables@10.0.0
  - @wbce-d9/utils@10.0.0

## 10.0.0

### Major Changes

- a561d87: Migrate to Node.js 22 runtime

### Patch Changes

- Updated dependencies [a561d87]
  - @wbce-d9/composables@10.0.0
  - @wbce-d9/constants@10.0.0
  - @wbce-d9/types@10.0.0
  - @wbce-d9/utils@10.0.0

## 9.27.4

### Patch Changes

- bdcd952: Security update change, manual and dependabot updates
- Updated dependencies [bdcd952]
  - @wbce-d9/composables@9.29.2
  - @wbce-d9/utils@9.29.3

## 9.27.3

### Patch Changes

- Updated dependencies [3e74c9e]
  - @wbce-d9/types@9.28.1
  - @wbce-d9/composables@9.29.1
  - @wbce-d9/utils@9.29.2

## 9.27.2

### Patch Changes

- Updated dependencies [f907b36]
  - @wbce-d9/utils@9.29.2
  - @wbce-d9/composables@9.29.1

## 9.27.1

### Patch Changes

- Updated dependencies [40644e2]
  - @wbce-d9/composables@9.29.0
  - @wbce-d9/types@9.28.0
  - @wbce-d9/utils@9.29.1

## 9.27.0

### Minor Changes

- af89302: npm security update

### Patch Changes

- Updated dependencies [af89302]
  - @wbce-d9/composables@9.28.0
  - @wbce-d9/constants@9.28.0
  - @wbce-d9/types@9.27.0
  - @wbce-d9/utils@9.29.1

## 9.26.7

### Patch Changes

- Updated dependencies [91ab5d6]
  - @wbce-d9/constants@9.27.0
  - @wbce-d9/types@9.27.0
  - @wbce-d9/utils@9.29.0
  - @wbce-d9/composables@9.27.2

## 9.26.6

### Patch Changes

- b59e970: npm security updates
- Updated dependencies [b59e970]
  - @wbce-d9/composables@9.27.1
  - @wbce-d9/constants@9.26.4
  - @wbce-d9/types@9.26.4
  - @wbce-d9/utils@9.28.1

## 9.26.5

### Patch Changes

- Updated dependencies [7c1b7c7]
  - @wbce-d9/composables@9.27.0
  - @wbce-d9/utils@9.28.0

## 9.26.4

### Patch Changes

- Updated dependencies [9740cc5]
  - @wbce-d9/utils@9.27.0
  - @wbce-d9/composables@9.26.4

## 9.26.3

### Patch Changes

- f1b4684: change package organization
- Updated dependencies [f1b4684]
  - @wbce-d9/composables@9.26.3
  - @wbce-d9/constants@9.26.3
  - @wbce-d9/types@9.26.3
  - @wbce-d9/utils@9.26.3

## 9.26.2

### Patch Changes

- 973f4bb: update packages
- Updated dependencies [973f4bb]
  - @wbce-d9/composables@9.26.2
  - @wbce-d9/constants@9.26.2
  - @wbce-d9/types@9.26.2
  - @wbce-d9/utils@9.26.2

## 9.26.1

### Patch Changes

- 9e4a63a: @directus9
- Updated dependencies [9e4a63a]
  - @wbce-d9/composables@9.26.1
  - @wbce-d9/constants@9.26.1
  - @wbce-d9/types@9.26.1
  - @wbce-d9/utils@9.26.1

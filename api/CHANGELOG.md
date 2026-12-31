# @wbce-d9/api

## 12.11.1

### Patch Changes

- [#578](https://github.com/LaWebcapsule/d9/pull/578)
  [`f50a916`](https://github.com/LaWebcapsule/d9/commit/f50a9168a2e394f982feb878024cdbeadac92f8d) - On Oracle, the
  `year()` function now returns the calendar year. It returned the ISO week-numbering year, which can differ from the
  calendar year between December 29 and January 3 (2026 instead of 2025 for `2025-12-29`).
- Updated dependencies [[`19c05b9`](https://github.com/LaWebcapsule/d9/commit/19c05b9dc6558f2ea4b71caa38d5b18445148106),
  [`19c05b9`](https://github.com/LaWebcapsule/d9/commit/19c05b9dc6558f2ea4b71caa38d5b18445148106)]:
  - @wbce-d9/extensions-sdk@10.2.3
  - @wbce-d9/app@11.5.4

## 12.11.0

### Minor Changes

- [#562](https://github.com/LaWebcapsule/d9/pull/562)
  [`400dc35`](https://github.com/LaWebcapsule/d9/commit/400dc35524c10971bfffbbe4b796de486bd4ee1c) - security:
  `DB_CLIENT=sqlite3` now runs on better-sqlite3 13.2.0 instead of the unmaintained sqlite3 5.1.6, whose install
  (GHSA-343g-5v7x-x325, CVE-2026-140118, GHSA-5qxq-cgm8-6j7r, CVE-2026-140119, GHSA-9239-v992-p74f, CVE-2026-140229,
  GHSA-xm6h-2993-3ch9, CVE-2026-140230, GHSA-9hmx-4f52-v64x, CVE-2026-140231, GHSA-wpwg-r92p-fjjh, CVE-2026-140234,
  GHSA-rgjp-p5j7-w36x, CVE-2026-140235, GHSA-qv2w-fc3h-pm27, CVE-2026-140236, GHSA-p96f-8xj2-g85p, CVE-2026-140237,
  GHSA-mpg7-vg3p-wc3m, CVE-2026-140238, GHSA-ffhw-4r4q-5cwv, CVE-2026-140239, GHSA-7c32-79xj-j3jp, CVE-2026-140240,
  GHSA-72fp-85cc-g945, CVE-2026-140241, GHSA-mhqm-9wj8-w7r4, CVE-2026-140244, GHSA-jmj2-9c5q-vw73, CVE-2026-140245,
  GHSA-hqgx-p3r3-2cfg, CVE-2026-140246, GHSA-gvrf-jx37-rjv5, CVE-2026-140247, GHSA-6wwr-g865-f46r, CVE-2026-140248,
  GHSA-4pf9-5fpx-xmr6, CVE-2026-140249, GHSA-3wwj-8j6r-q339, CVE-2026-140250, GHSA-98v3-7xjr-fg83, CVE-2026-140251,
  GHSA-25mm-r35j-6hgm, CVE-2026-140252) chain pulled tar 7 (GHSA-343g-5v7x-x325 / CVE-2026-140118, GHSA-5qxq-cgm8-6j7r /
  CVE-2026-140119, GHSA-9239-v992-p74f / CVE-2026-140229, GHSA-xm6h-2993-3ch9 / CVE-2026-140230, GHSA-9hmx-4f52-v64x /
  CVE-2026-140231, GHSA-wpwg-r92p-fjjh / CVE-2026-140234, GHSA-rgjp-p5j7-w36x / CVE-2026-140235, GHSA-qv2w-fc3h-pm27 /
  CVE-2026-140236, GHSA-p96f-8xj2-g85p / CVE-2026-140237, GHSA-mpg7-vg3p-wc3m / CVE-2026-140238, GHSA-ffhw-4r4q-5cwv /
  CVE-2026-140239, GHSA-7c32-79xj-j3jp / CVE-2026-140240, GHSA-72fp-85cc-g945 / CVE-2026-140241, GHSA-mhqm-9wj8-w7r4 /
  CVE-2026-140244, GHSA-jmj2-9c5q-vw73 / CVE-2026-140245, GHSA-hqgx-p3r3-2cfg / CVE-2026-140246, GHSA-gvrf-jx37-rjv5 /
  CVE-2026-140247, GHSA-6wwr-g865-f46r / CVE-2026-140248, GHSA-4pf9-5fpx-xmr6 / CVE-2026-140249, GHSA-3wwj-8j6r-q339 /
  CVE-2026-140250, GHSA-98v3-7xjr-fg83 / CVE-2026-140251, GHSA-25mm-r35j-6hgm / CVE-2026-140252). `DB_CLIENT` keeps the
  `sqlite3` value, and existing database files open and migrate with the new driver.

  ## Breaking changes
  - Double-quoted text is always an identifier, no longer a string when it names no column: a view or trigger that
    relies on this (`SELECT "active" AS status` with no `active` column) fails with `no such column` when used, as does
    such raw SQL in extensions and flows. Before upgrading, list them with
    `SELECT type, name, sql FROM sqlite_master WHERE type IN ('view', 'trigger')` and single-quote those strings.
  - `DB_FILENAME` must be a plain path: a `file:` URI is opened as a file of that name. `DB_FLAGS` is ignored.
  - Extensions see a knex client class in `knex.client.config.client` instead of `'sqlite3'`, and the raw connection is
    a better-sqlite3 `Database`, whose API is synchronous. `knex.client.dialect` is still `sqlite3`.

### Patch Changes

- [#563](https://github.com/LaWebcapsule/d9/pull/563)
  [`5578a3a`](https://github.com/LaWebcapsule/d9/commit/5578a3a0eea38d541f59af5be02466edeb39123e) - `aggregate` and
  `groupBy` queries now count each item once instead of once per joined row when the filter or the role's permission
  crosses a to-many relation. The `count()` function on a to-many field now counts each related item once when the
  permission on the related collection crosses a to-many relation, and no longer fails with an ambiguous column error
  when that permission joins the related collection again. A collection named `inner` can now be read with a filter or
  sort across a to-many relation.

- [#562](https://github.com/LaWebcapsule/d9/pull/562)
  [`400dc35`](https://github.com/LaWebcapsule/d9/commit/400dc35524c10971bfffbbe4b796de486bd4ee1c) - security:
  `ASSETS_TRANSFORM_MAX_CONCURRENT` now counts a transformation as soon as it is admitted. A burst of requests could all
  (GHSA-343g-5v7x-x325, CVE-2026-140118, GHSA-5qxq-cgm8-6j7r, CVE-2026-140119, GHSA-9239-v992-p74f, CVE-2026-140229,
  GHSA-xm6h-2993-3ch9, CVE-2026-140230, GHSA-9hmx-4f52-v64x, CVE-2026-140231, GHSA-wpwg-r92p-fjjh, CVE-2026-140234,
  GHSA-rgjp-p5j7-w36x, CVE-2026-140235, GHSA-qv2w-fc3h-pm27, CVE-2026-140236, GHSA-p96f-8xj2-g85p, CVE-2026-140237,
  GHSA-mpg7-vg3p-wc3m, CVE-2026-140238, GHSA-ffhw-4r4q-5cwv, CVE-2026-140239, GHSA-7c32-79xj-j3jp, CVE-2026-140240,
  GHSA-72fp-85cc-g945, CVE-2026-140241, GHSA-mhqm-9wj8-w7r4, CVE-2026-140244, GHSA-jmj2-9c5q-vw73, CVE-2026-140245,
  GHSA-hqgx-p3r3-2cfg, CVE-2026-140246, GHSA-gvrf-jx37-rjv5, CVE-2026-140247, GHSA-6wwr-g865-f46r, CVE-2026-140248,
  GHSA-4pf9-5fpx-xmr6, CVE-2026-140249, GHSA-3wwj-8j6r-q339, CVE-2026-140250, GHSA-98v3-7xjr-fg83, CVE-2026-140251,
  GHSA-25mm-r35j-6hgm, CVE-2026-140252) get through before the first one reached sharp, which only counts a task once
  its source has been read
- Updated dependencies [[`f853788`](https://github.com/LaWebcapsule/d9/commit/f853788aa3e5b4848c015213c172f5a5bc362b99),
  [`400dc35`](https://github.com/LaWebcapsule/d9/commit/400dc35524c10971bfffbbe4b796de486bd4ee1c)]:
  - @wbce-d9/utils@10.0.8
  - @wbce-d9/schema@10.0.3
  - @wbce-d9/app@11.5.3
  - @wbce-d9/extensions-sdk@10.2.2
  - @wbce-d9/storage-driver-azure@10.0.8
  - @wbce-d9/storage-driver-cloudinary@10.0.10
  - @wbce-d9/storage-driver-gcs@10.0.8
  - @wbce-d9/storage-driver-local@10.0.8
  - @wbce-d9/storage-driver-s3@10.0.10

## 12.10.1

### Patch Changes

- [#569](https://github.com/LaWebcapsule/d9/pull/569)
  [`9e74ea7`](https://github.com/LaWebcapsule/d9/commit/9e74ea7ec66ae03f704589d448876c2812ad2073) - security: fixed
  aliased fields with the "conceal" or "hash" special returned unmasked (GHSA-x5h9-gjch-p4pc). This happened when a
  relation had its own aliases in `deep`, or through an alias of the query used in a related collection. Aliases now
  only apply to the level where they are defined: use the `_alias` of the relation in `deep` instead, f.e.
  `fields=author.n&deep[author][_alias][n]=name`.

## 12.10.0

### Minor Changes

- [#523](https://github.com/LaWebcapsule/d9/pull/523)
  [`05c7d6b`](https://github.com/LaWebcapsule/d9/commit/05c7d6b3e8c85bab61078d2388f923041c3342aa) - `GET` and
  `HEAD /assets/:id` now answer conditional requests: responses carry a weak `ETag` and a matching `If-None-Match` gets
  a `304 Not Modified` without streaming the file. `If-Modified-Since` alone still returns the file. The `Last-Modified`
  header is now also sent on SQLite, where it was silently missing, and is no longer sent for presets (`?key=`), which
  can change under the same key.

  System presets are no longer altered by the requests that use them: `format: 'auto'` is negotiated on every request
  instead of keeping the format of the first one, and a new variant is no longer generated on every request.

  Following [RFC 9110 §14.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-14.2), `Range` is now evaluated after
  the preconditions, so a matching `If-None-Match` gets a `304` whatever the range. A transformation requested with a
  `Range` is no longer generated from a truncated source.

### Patch Changes

- [#564](https://github.com/LaWebcapsule/d9/pull/564)
  [`e936477`](https://github.com/LaWebcapsule/d9/commit/e9364774e72172ce553fe314655d4b378d12b47e) - security: A refused
  request no longer leaves side effects behind (GHSA-mc26-xjjg-h6mv): deleting a flow without permission no
  (GHSA-p623-wgx3-wxp8) longer detaches its operations from each other, deleting a user without permission no longer
  clears the sender of their notifications, and a refused comment no longer notifies or emails the users it mentions. A
  mention on a missing item no longer notifies anyone, admins included, and mentioning a user the author can't see
  refuses the comment with `403`

## 12.9.5

### Patch Changes

- [#558](https://github.com/LaWebcapsule/d9/pull/558)
  [`de76585`](https://github.com/LaWebcapsule/d9/commit/de765851b2272e423c0f4d64e67757178321855a) - security: bump
  @aws-sdk/client-sesv2, @aws-sdk/client-s3 and @aws-sdk/lib-storage to 3.1189.0, which no longer depend on
  fast-xml-parser (GHSA-7cfw-w2rf-f3jc / CVE-2026-141469, GHSA-474x-hrwr-fgx4 / CVE-2026-126066)

- [#555](https://github.com/LaWebcapsule/d9/pull/555)
  [`c98ea84`](https://github.com/LaWebcapsule/d9/commit/c98ea84b9e52c4e74de8ba49c36e2927418218a1) - Added
  `AUTH_<PROVIDER>_DEFAULT_REDIRECT_URL` (OpenID and OAuth2): URL to redirect to when `/auth/login/<provider>/callback`
  can't retrieve the login redirect set by `/auth/login/<provider>`. Without it, d9 redirects to `/admin/login`, as
  OpenID already did (OAuth2 used to return a 401 error).
- Updated dependencies [[`de76585`](https://github.com/LaWebcapsule/d9/commit/de765851b2272e423c0f4d64e67757178321855a),
  [`de76585`](https://github.com/LaWebcapsule/d9/commit/de765851b2272e423c0f4d64e67757178321855a),
  [`de76585`](https://github.com/LaWebcapsule/d9/commit/de765851b2272e423c0f4d64e67757178321855a),
  [`d5dfa2f`](https://github.com/LaWebcapsule/d9/commit/d5dfa2f6588483d0de5caa530de87cf4cf6166d7)]:
  - @wbce-d9/storage-driver-s3@10.0.9
  - @wbce-d9/app@11.5.2

## 12.9.4

### Patch Changes

- [#552](https://github.com/LaWebcapsule/d9/pull/552)
  [`fb931fe`](https://github.com/LaWebcapsule/d9/commit/fb931fe15f60f7fe69a775114db0c8d0c7d2234c) - security: Escaped
  the project name, color, logo and URL in the bundled mail templates (GHSA-788p-cvgf-q973), so a project setting can no
  longer inject markup into the emails sent by d9. The project color, which is written into a `style` attribute, is only
  used when it is a hex color and otherwise replaced by the default color. The `html` body of the base layout is still
  rendered as is.

- [#552](https://github.com/LaWebcapsule/d9/pull/552)
  [`fb931fe`](https://github.com/LaWebcapsule/d9/commit/fb931fe15f60f7fe69a775114db0c8d0c7d2234c) - security: Fixed
  stored cross-site scripting through the project color (GHSA-788p-cvgf-q973): the app wrote `project_color` unescaped
  into the markup of its generated favicon. The favicon now only uses a hex color, from the project color or else from
  `--primary`, and falls back to the default purple otherwise. The login page applies the same rule before deriving its
  colors, so an invalid color no longer breaks it. The `project_color` system field also gets a validation rule, so
  saving the settings with a `project_color` that isn't a hex color (`#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa`) is
  refused.
- Updated dependencies [[`fb931fe`](https://github.com/LaWebcapsule/d9/commit/fb931fe15f60f7fe69a775114db0c8d0c7d2234c),
  [`395ce45`](https://github.com/LaWebcapsule/d9/commit/395ce45bca21c38b0506143abd55439c96a5f1d2)]:
  - @wbce-d9/app@11.5.1

## 12.9.3

### Patch Changes

- [#541](https://github.com/LaWebcapsule/d9/pull/541)
  [`7373554`](https://github.com/LaWebcapsule/d9/commit/737355468b41a1835a22cae77d0993926e15f117) - security: Fixed an
  SQL injection through the geometry field type (GHSA-chfm-g7r3-vv42): `POST /collections` didn't check the types of the
  fields it creates, and any type starting with `geometry` had its subtype written into the `CREATE TABLE` statement as
  is. Only the known geometry types (`geometry`, `geometry.Point`, `geometry.LineString`, `geometry.Polygon`,
  `geometry.MultiPoint`, `geometry.MultiLineString`, `geometry.MultiPolygon`) are now accepted when a column is created.
- Updated dependencies
  [[`2138dc1`](https://github.com/LaWebcapsule/d9/commit/2138dc1f229351b31d738c351714d011409e9f61)]:
  - @wbce-d9/app@11.5.0

## 12.9.2

### Patch Changes

- [#534](https://github.com/LaWebcapsule/d9/pull/534)
  [`eab2e32`](https://github.com/LaWebcapsule/d9/commit/eab2e326c6c27b87955b02d491f384545416c3db) - security: Fixed
  update and delete by query evaluating the `filter` without the caller's read permissions (GHSA-2xcm-7h22-3m66). The
  items matched by the filter revealed values of fields the user can't read. The filter is now checked against the
  user's read permissions, like a read: filtering on a field they can't read is refused with `403`, and rows they can't
  read are not matched. This includes `DELETE /users` by query.

  This changes nested one-to-many updates too: the related items left out of the payload (or listed in `delete`) are
  looked up with the user's read permissions before being detached or deleted. A user who can't read the related
  collection, or the fields of the relation, now gets a `403` for the whole update instead of detaching or deleting
  items they can't see. Related items hidden from them by a read permission filter are left untouched.

- [#539](https://github.com/LaWebcapsule/d9/pull/539)
  [`dc3b3cb`](https://github.com/LaWebcapsule/d9/commit/dc3b3cb4f4f08034a9005e2935f5e2be44981f6a) - security: Validating
  a batch of items no longer modifies the permission shared by the request, so every item is checked against
  (GHSA-8fq9-3c25-x53p) the role's own validation rule.

- [`b410b6f`](https://github.com/LaWebcapsule/d9/commit/b410b6fbe8348d9134a10dd93e74306e541e0026) - Mail templates are
  now looked up by the Liquid engine in its template folders only (`EXTENSIONS_PATH/templates`, then the system
  templates), so a template name such as `../x` or an absolute path no longer renders a file outside them
  (GHSA-mf59-3w52-vvfv). A custom template that is a symbolic link to a file outside these folders is no longer
  rendered: copy the file, or link the whole `templates` folder instead. In a template, an `include`, `render` or
  `layout` name starting with `./` or `../` is now looked up next to that template first, then in the template folders
  (still within them).

- [#536](https://github.com/LaWebcapsule/d9/pull/536)
  [`720d4b8`](https://github.com/LaWebcapsule/d9/commit/720d4b8900134ea389c9e69583e116ab43af40ad) - `engines.node`
  accepts Node.js 24 again (`^22 || ^24`), so you can check your project on Node.js 24 before d9 requires it without
  `engine-strict` blocking the install. isolated-vm is updated to 6.2.0.

- [#535](https://github.com/LaWebcapsule/d9/pull/535)
  [`bcbd0c6`](https://github.com/LaWebcapsule/d9/commit/bcbd0c69dce22447b454b081bf3d43821edf0431) - security: Fixed
  `POST /users/invite` re-sending the invitation of an already invited user, with an unchanged role, without any
  (GHSA-p623-wgx3-wxp8) check: the caller didn't need any permission, also when unauthenticated, and an `invite_url`
  outside of `USER_INVITE_URL_ALLOW_LIST` was used for the link. Re-sending now needs update access to the invited user
  and an allowed `invite_url`, like an invite that changes the role.

- [#533](https://github.com/LaWebcapsule/d9/pull/533)
  [`2217501`](https://github.com/LaWebcapsule/d9/commit/221750104acb8a4a2fcd265a13271031f0d7a50a) - security: Fixed
  public registration sending the confirmation link to the address as typed instead of the address of the account it
  (GHSA-8xp8-xrh2-88vr) matched (GHSA-8xp8-xrh2-88vr). On MySQL/MariaDB, whose default collations are
  accent-insensitive, an accented look-alike such as `vïctïm@example.com` matched the pending account
  `victim@example.com` and received its link. A resend is now only sent when the typed address equals the stored one
  (ignoring case), the mail and token use the stored address, and `verify-email` rejects a token whose address isn't
  exactly the stored one.
- Updated dependencies
  [[`720d4b8`](https://github.com/LaWebcapsule/d9/commit/720d4b8900134ea389c9e69583e116ab43af40ad)]:
  - @wbce-d9/extensions-sdk@10.2.1
  - @wbce-d9/app@11.4.1

## 12.9.1

### Patch Changes

- [#519](https://github.com/LaWebcapsule/d9/pull/519)
  [`fbeda59`](https://github.com/LaWebcapsule/d9/commit/fbeda5945c22705c3d93719716881b55103ee3bf) - Sorting by a field
  of a to-many relation no longer breaks with a doubly quoted `directus_row_number` alias on newer knex versions.

## 12.9.0

### Minor Changes

- [#516](https://github.com/LaWebcapsule/d9/pull/516)
  [`36cf983`](https://github.com/LaWebcapsule/d9/commit/36cf983e698ff779529bc9f108c4317ed36175cf) - d9 will move to
  Node.js 24 in its next major release, scheduled for 2027-01-31, before Node.js 22 reaches its end of life. The API now
  logs a warning at startup on Node.js 22. `engines.node` is now `^22` in the API and the extensions SDK, so npm warns
  when installing on Node.js 24 or later. See
  [Supported Node.js Versions](https://d9.webcapsule.io/self-hosted/node-versions.html).

### Patch Changes

- [#530](https://github.com/LaWebcapsule/d9/pull/530)
  [`de68b0b`](https://github.com/LaWebcapsule/d9/commit/de68b0bd2e140ddd90725c9572172bbd3dc85aae) - security: Image
  transformations now refuse an output larger than `ASSETS_TRANSFORM_IMAGE_MAX_DIMENSION` on either side with
  (GHSA-7vcx-mhxq-9j96) `400 ILLEGAL_ASSET_TRANSFORMATION`, instead of letting `width`/`height` or a `resize`/`extend`
  transform allocate an unbounded image (GHSA-7vcx-mhxq-9j96). When the transforms include `trim`, a resize that leaves
  a side to follow the aspect ratio is capped to `ASSETS_TRANSFORM_IMAGE_MAX_DIMENSION` on that side (`fit: 'inside'`),
  and a resize with `fit: 'outside'` is refused.

- [#527](https://github.com/LaWebcapsule/d9/pull/527)
  [`88a884a`](https://github.com/LaWebcapsule/d9/commit/88a884a7cad780a01799ff8e3ee5382b26372145) - security: Fixed a
  prototype pollution in the `deep` query parameter: nested keys named after inherited properties (e.g.
  (GHSA-gwvv-rr68-cmv6) `toString.call`) could overwrite a shared built-in and crash the server with one unauthenticated
  request (GHSA-gwvv-rr68-cmv6). Every other place the API writes values at a dynamic path (GraphQL nested arguments and
  aliases, CSV import column names, schema diffs, share permissions, nested environment config) now uses the same
  own-properties-only setter.

- [#517](https://github.com/LaWebcapsule/d9/pull/517)
  [`15eddbc`](https://github.com/LaWebcapsule/d9/commit/15eddbc2b95a820449900b9187d3333b85058173) - `meta=filter_count`
  and `meta=total_count` now count distinct items instead of joined rows when the filter or the role's permission
  crosses a to-many relation.

- [#528](https://github.com/LaWebcapsule/d9/pull/528)
  [`23aa126`](https://github.com/LaWebcapsule/d9/commit/23aa12647137e25e52842eedf5ce2c503186bd49) - security: Upgraded
  `graphql` to 16.15.0, which bounds the work spent validating duplicated fields: a query repeating the same
  (GHSA-7hmh-pfrp-vcx4) fields many times is now rejected with a GraphQL validation error instead of blocking the API
  for minutes (GHSA-7hmh-pfrp-vcx4)

- [#529](https://github.com/LaWebcapsule/d9/pull/529)
  [`009767d`](https://github.com/LaWebcapsule/d9/commit/009767d2fe77aafb8ae8c0b1136f20387ca291db) - security:
  `POST /utils/hash/verify` and the `utils_hash_verify` GraphQL mutation now reject hashes whose argon2 cost parameters
  (GHSA-xw72-c69j-h2rj) are not plain positive integers or exceed the ones d9 generates, or whose version is not one
  argon2 defines, with `400 INVALID_PAYLOAD` (GHSA-xw72-c69j-h2rj)

- [#518](https://github.com/LaWebcapsule/d9/pull/518)
  [`f9e231f`](https://github.com/LaWebcapsule/d9/commit/f9e231fcd52aeda8a7662499efda974cc030d127) - Deselecting
  one-to-many items now nullifies or deletes every removed child, not only the first page (100 by default) of them.

- [#522](https://github.com/LaWebcapsule/d9/pull/522)
  [`8575634`](https://github.com/LaWebcapsule/d9/commit/8575634f4e39b4d6f46e94d7550ae4e25454ba27) - The OpenID auth
  driver no longer exits the API when its provider can't be discovered: the failure is logged at startup and logins
  answer `503 SERVICE_UNAVAILABLE` until the provider is back.

- [#511](https://github.com/LaWebcapsule/d9/pull/511)
  [`4cc2339`](https://github.com/LaWebcapsule/d9/commit/4cc23396651328e794a8fe80bc10326cc52d3c36) - Fixed public
  registration never activating an account: `GET /auth/login/register/verify-email` answered `403 FORBIDDEN` for every
  valid link, and the 60 second limit on confirmation mails was never applied. The local driver wrote the `system-only`
  field `auth_data` through a service that carries an accountability, which the payload service refuses.

- [#510](https://github.com/LaWebcapsule/d9/pull/510)
  [`bf742a9`](https://github.com/LaWebcapsule/d9/commit/bf742a941a7f35372346e5811a024a9a0594861c) -
  `POST /auth/login/register` now rejects a `verification_url` that isn't in `AUTH_<PROVIDER>_REGISTER_URL_ALLOW_LIST`
  with `400 INVALID_PAYLOAD` before responding, instead of answering `204` and silently sending no email.

- [#521](https://github.com/LaWebcapsule/d9/pull/521)
  [`de0b57b`](https://github.com/LaWebcapsule/d9/commit/de0b57b5202996b601730b3e48358666afefec1a) - String fields now
  accept the case-insensitive `ieq` filter operator in REST and GraphQL, the filter builder offers it, and validation
  rules using it are enforced.
- Updated dependencies [[`de0b57b`](https://github.com/LaWebcapsule/d9/commit/de0b57b5202996b601730b3e48358666afefec1a),
  [`36cf983`](https://github.com/LaWebcapsule/d9/commit/36cf983e698ff779529bc9f108c4317ed36175cf),
  [`9ecf689`](https://github.com/LaWebcapsule/d9/commit/9ecf689f95395929c42461d7a0570e514405bde1),
  [`de0b57b`](https://github.com/LaWebcapsule/d9/commit/de0b57b5202996b601730b3e48358666afefec1a)]:
  - @wbce-d9/utils@10.0.7
  - @wbce-d9/extensions-sdk@10.2.0
  - @wbce-d9/schema@10.0.2
  - @wbce-d9/app@11.4.1
  - @wbce-d9/exceptions@10.0.1
  - @wbce-d9/storage-driver-azure@10.0.7
  - @wbce-d9/storage-driver-cloudinary@10.0.9
  - @wbce-d9/storage-driver-gcs@10.0.7
  - @wbce-d9/storage-driver-local@10.0.7
  - @wbce-d9/storage-driver-s3@10.0.8

## 12.8.0

### Minor Changes

- [#499](https://github.com/LaWebcapsule/d9/pull/499)
  [`da52f9f`](https://github.com/LaWebcapsule/d9/commit/da52f9fc57205bbb2e5594b6b3ab18d9ff240f62) - Added Live Preview,
  ported from Directus 10.2 (GPLv3): set a Preview URL template in a collection's settings to show the item's page of
  your website next to the item form, or in a separate window. The preview reloads on save, and only `http(s)` URLs are
  previewed. `{{$lang}}` in the Preview URL inserts the language being edited in the item's translations field.

### Patch Changes

- [#501](https://github.com/LaWebcapsule/d9/pull/501)
  [`8a9c8dc`](https://github.com/LaWebcapsule/d9/commit/8a9c8dca1c5c315468b1963b428d1ba923f8c438) - security: bump joi
  to 18.3.2 (GHSA-4528-x5fx-h6hg / CVE-2026-118772)

- [#501](https://github.com/LaWebcapsule/d9/pull/501)
  [`8a9c8dc`](https://github.com/LaWebcapsule/d9/commit/8a9c8dca1c5c315468b1963b428d1ba923f8c438) - security: bump qs to
  6.16.1 (GHSA-6pq8-jhm2-2vcw / CVE-2026-110816)

- [#490](https://github.com/LaWebcapsule/d9/pull/490)
  [`f5d3826`](https://github.com/LaWebcapsule/d9/commit/f5d3826df336e20461cac11b1306d9e006369ec9) - Register
  `directus_sessions.session_id`, `directus_sessions.fallback_token` and `directus_activity.session_id` as system fields
  so schema snapshots no longer export them and schema apply can no longer drop them, and ignore system fields listed in
  snapshots from older versions so those snapshots still apply ([#478](https://github.com/LaWebcapsule/d9/issues/478))
- Updated dependencies [[`8a9c8dc`](https://github.com/LaWebcapsule/d9/commit/8a9c8dca1c5c315468b1963b428d1ba923f8c438),
  [`da52f9f`](https://github.com/LaWebcapsule/d9/commit/da52f9fc57205bbb2e5594b6b3ab18d9ff240f62),
  [`b25f94e`](https://github.com/LaWebcapsule/d9/commit/b25f94e0f539179e93b487704b166b7f0e51fe86),
  [`4147402`](https://github.com/LaWebcapsule/d9/commit/414740270e61613db8fd4f744d3129eacb150ef3),
  [`9ff7fbf`](https://github.com/LaWebcapsule/d9/commit/9ff7fbfc482718d108487dbdd74e0ecc2da4fe91),
  [`106f4e4`](https://github.com/LaWebcapsule/d9/commit/106f4e4a0df0272c26e601f920e9b69541cad05c),
  [`36e451f`](https://github.com/LaWebcapsule/d9/commit/36e451f3bfaf23e7125fc08fabad44af63801bd2)]:
  - @wbce-d9/utils@10.0.6
  - @wbce-d9/app@11.4.0
  - @wbce-d9/specs@9.27.0
  - @wbce-d9/schema@10.0.1
  - @wbce-d9/extensions-sdk@10.1.1
  - @wbce-d9/constants@10.0.1
  - @wbce-d9/storage-driver-azure@10.0.6
  - @wbce-d9/storage-driver-cloudinary@10.0.8
  - @wbce-d9/storage-driver-gcs@10.0.6
  - @wbce-d9/storage-driver-local@10.0.6
  - @wbce-d9/storage-driver-s3@10.0.7
  - @wbce-d9/exceptions@10.0.1

## 12.7.4

### Patch Changes

- [#474](https://github.com/LaWebcapsule/d9/pull/474)
  [`6c59127`](https://github.com/LaWebcapsule/d9/commit/6c59127a964524cddf757f7bafd2f21861a76f39) - Fix OpenID/OAuth2
  login and cookie paths when `PUBLIC_URL` contains a path prefix (redirect_uri mismatch and hard-coded cookie scopes)

## 12.7.3

### Patch Changes

- [#483](https://github.com/LaWebcapsule/d9/pull/483)
  [`aacdd03`](https://github.com/LaWebcapsule/d9/commit/aacdd039937e19e2cbcecc6924a965616f884736) - security: bump
  nodemailer to 10.2.1 (GHSA-8c8m-p3m8-cjg8, GHSA-m943-m63m-w62w, GHSA-85x2-q946-cp5h)

- [#479](https://github.com/LaWebcapsule/d9/pull/479)
  [`41ead8b`](https://github.com/LaWebcapsule/d9/commit/41ead8bd2633f9413c73935c3fba029845e0eb80) - security: bump
  sanitize-html to 2.18.1 (GHSA-cv27-6wvh-8x7j / CVE-2026-113661, GHSA-x3q4-9hxx-gx8m / CVE-2026-113654,
  GHSA-374f-7chj-9948 / CVE-2026-113657)

- [#465](https://github.com/LaWebcapsule/d9/pull/465)
  [`ff27c30`](https://github.com/LaWebcapsule/d9/commit/ff27c30fa40a919dfe24a9968bd06eeb9b68a965) - security: the
  `authorization` and `cookie` headers and the `access_token` query parameter of the request that triggers a
  (GHSA-f24x-rm6g-3w5v) webhook or manual flow are redacted in the log operation and in the flow logs, so that admins
  can't hijack the session of the user (GHSA-f24x-rm6g-3w5v)

- [#476](https://github.com/LaWebcapsule/d9/pull/476)
  [`86ade75`](https://github.com/LaWebcapsule/d9/commit/86ade753e889713fd59b543b482150a655a64cf2) - security: when the
  rate limiter is enabled, a GraphQL request consumes one point per root field of the executed (GHSA-ph52-67fq-75wj,
  CVE-2026-35441) operation instead of one point per request, so repeating expensive reads under aliases with different
  arguments counts against the client IP's budget (GHSA-ph52-67fq-75wj). Raise `RATE_LIMITER_POINTS` if your clients
  send documents with many root fields.

- [#468](https://github.com/LaWebcapsule/d9/pull/468)
  [`cfb05b8`](https://github.com/LaWebcapsule/d9/commit/cfb05b8fc5bb00d15b00ed385caa848f694b2ccf) - security: a GraphQL
  query field returning a scalar, repeated under several aliases with the same arguments, is only (GHSA-6q22-g298-grjh)
  resolved once per request, to prevent amplifying expensive resolvers such as `server_health` (GHSA-6q22-g298-grjh)

- [#475](https://github.com/LaWebcapsule/d9/pull/475)
  [`7914db7`](https://github.com/LaWebcapsule/d9/commit/7914db700b5134d019074a18b958480d5819e0fd) - security: add a
  metadata-only asset resolution for HEAD requests, only open the storage read stream once an image (CVE-2025-30350,
  GHSA-rv78-qqrq-73m5, CVE-2025-30225, GHSA-j8xj-7jff-46mx) transformation has been validated, and release per-read S3
  clients when their stream closes, preventing repeated requests from exhausting the S3 connections and making all
  assets unavailable (GHSA-rv78-qqrq-73m5, GHSA-j8xj-7jff-46mx)
- Updated dependencies [[`aacdd03`](https://github.com/LaWebcapsule/d9/commit/aacdd039937e19e2cbcecc6924a965616f884736),
  [`be77810`](https://github.com/LaWebcapsule/d9/commit/be7781069ea8af02a7d77b7fa6bd089f7254a107),
  [`7914db7`](https://github.com/LaWebcapsule/d9/commit/7914db700b5134d019074a18b958480d5819e0fd)]:
  - @wbce-d9/storage-driver-cloudinary@10.0.7
  - @wbce-d9/update-check@10.0.5
  - @wbce-d9/app@11.3.1
  - @wbce-d9/storage-driver-s3@10.0.6

## 12.7.2

### Patch Changes

- [#460](https://github.com/LaWebcapsule/d9/pull/460)
  [`e1fe7c5`](https://github.com/LaWebcapsule/d9/commit/e1fe7c589d915c88db1599f76d4e2bc9015ee494) - security: the
  `search` query parameter, including `_search` in `deep` and the `filter_count` metadata, only matches the
  (GHSA-7wq3-jr35-275c) fields the role is allowed to read, to prevent enumerating the values of the other fields
  (GHSA-7wq3-jr35-275c)

## 12.7.1

### Patch Changes

- [#452](https://github.com/LaWebcapsule/d9/pull/452)
  [`36afd9d`](https://github.com/LaWebcapsule/d9/commit/36afd9dba10a3ccc895d49829191d8bbce710eca) - security: bump axios
  to 1.20.0 (GHSA-3pq3-5fj3-cg6v / CVE-2026-101898, GHSA-44g4-m2mj-wpvx / CVE-2026-101899, GHSA-4hqw-qxg8-jxx2 /
  CVE-2026-101900, GHSA-542g-h47m-68v8 / CVE-2026-101901, GHSA-9fr6-4gfg-395g / CVE-2026-101902, GHSA-c29m-xwm3-cm6r /
  CVE-2026-101903, GHSA-j8rh-479h-cp32 / CVE-2026-101904, GHSA-m8m8-qj5v-23w3 / CVE-2026-101905, GHSA-mghh-pgcx-3jjj /
  CVE-2026-101906, GHSA-r4gj-5m52-g5wh / CVE-2026-101907, GHSA-vh66-26gq-q6x8 / CVE-2026-101908, GHSA-x97p-jq2g-jp4f /
  CVE-2026-101909)

- [#440](https://github.com/LaWebcapsule/d9/pull/440)
  [`5f66176`](https://github.com/LaWebcapsule/d9/commit/5f66176697589d5363a6f6302e4fb90ad11d3359) - fix: a nested
  one-to-many update no longer writes the back-reference of a child already linked to its parent, so updating such a
  child no longer requires the update permission on that field, like a direct update of the child. Children linked to
  another parent still get it written as before ([#439](https://github.com/LaWebcapsule/d9/issues/439))
- Updated dependencies [[`36afd9d`](https://github.com/LaWebcapsule/d9/commit/36afd9dba10a3ccc895d49829191d8bbce710eca),
  [`d0e4fc0`](https://github.com/LaWebcapsule/d9/commit/d0e4fc0dfb66ccaa8238ed609576dc24bbd788d7),
  [`b7af94f`](https://github.com/LaWebcapsule/d9/commit/b7af94f7d1efcc7d8c7cd796a949eddf509a2c90),
  [`b7af94f`](https://github.com/LaWebcapsule/d9/commit/b7af94f7d1efcc7d8c7cd796a949eddf509a2c90)]:
  - @wbce-d9/app@11.3.0
  - @wbce-d9/extensions-sdk@10.1.0
  - @wbce-d9/utils@10.0.5
  - @wbce-d9/storage-driver-azure@10.0.5
  - @wbce-d9/storage-driver-cloudinary@10.0.6
  - @wbce-d9/storage-driver-gcs@10.0.5
  - @wbce-d9/storage-driver-local@10.0.5
  - @wbce-d9/storage-driver-s3@10.0.5

## 12.7.0

### Minor Changes

- [#430](https://github.com/LaWebcapsule/d9/pull/430)
  [`eb7890d`](https://github.com/LaWebcapsule/d9/commit/eb7890d705ca0ecf3e92d928a39e90265596f5bc) - Added the
  `AUTH_<PROVIDER>_REQUIRE_REFRESH_TOKEN` option for the OpenID and OAuth2 drivers (default `true`, which keeps the
  current behavior). Setting it to `false` lets users log in and renew their session when the identity provider issued
  no refresh token (for example Google when the account has already granted consent), instead of rejecting them with
  `INVALID_CREDENTIALS` / "No [OpenID] Session found". A stored refresh token is still checked against the provider.

  With the default, a login without a refresh token now redirects once to the provider with `prompt=consent` (as already
  done for a revoked token) instead of failing right away, and a stored refresh token is no longer overwritten with
  `null` when the provider does not issue a new one on login.

### Patch Changes

- [#441](https://github.com/LaWebcapsule/d9/pull/441)
  [`4e86904`](https://github.com/LaWebcapsule/d9/commit/4e869043bb2c092d5aa0d6e893407f79fe5663d0) - security: when
  `GRAPHQL_INTROSPECTION` is disabled, the GraphQL SDL is no longer served by `/server/specs/graphql` nor
  (GHSA-wxwm-3fxv-mrvx, CVE-2026-35413) by the `server_specs_graphql` query, as it exposes the same schema information
  as an introspection query (GHSA-wxwm-3fxv-mrvx / CVE-2026-35413)

- [#437](https://github.com/LaWebcapsule/d9/pull/437)
  [`a6ec87c`](https://github.com/LaWebcapsule/d9/commit/a6ec87c3b5057b5616a611169020f9ebdb1348d8) - security: password
  reset requests now always take at least the same minimum time, whatever the outcome (invalid (GHSA-jr94-gj3h-c8rf,
  CVE-2026-26185) `reset_url`, unknown or inactive user, mail error), so response timing no longer reveals whether an
  account exists (GHSA-jr94-gj3h-c8rf).

- [#451](https://github.com/LaWebcapsule/d9/pull/451)
  [`7792afb`](https://github.com/LaWebcapsule/d9/commit/7792afba141f9bd9249b132b16a40eba2d00a7b1) - security: Validate
  client-supplied values for `uuid` fields on create and store them lowercased (GHSA-9v9p-pxh4-qxj9)

- [#438](https://github.com/LaWebcapsule/d9/pull/438)
  [`16aa3cb`](https://github.com/LaWebcapsule/d9/commit/16aa3cb19341edf981582527a2ea13d3ed54b76c) - security: concealed
  fields (such as user passwords and tokens) of the payload received by an event-triggered flow are
  (GHSA-x3vm-88hf-gpxp, CVE-2025-53885) now masked in the "Log to Console" operation output and in the flow run
  revisions (GHSA-x3vm-88hf-gpxp)

- [#444](https://github.com/LaWebcapsule/d9/pull/444)
  [`d492d37`](https://github.com/LaWebcapsule/d9/commit/d492d37fa9d0ba2c5dcda9b8d4c42a3a82b13d78) - security: an access
  token passed in the query string is no longer written to the logs (GHSA-vw58-ph65-6rxp / (CVE-2024-47822)
  CVE-2024-47822)
- Updated dependencies [[`490e25e`](https://github.com/LaWebcapsule/d9/commit/490e25e6a1577514c097da123e74ab2f55a8968c),
  [`2db4d1d`](https://github.com/LaWebcapsule/d9/commit/2db4d1d6c4fa8339c590340bfe14f7595148b3b5),
  [`aba4181`](https://github.com/LaWebcapsule/d9/commit/aba4181682b087ffc0909cc355e4676572d8fa6c),
  [`0a82510`](https://github.com/LaWebcapsule/d9/commit/0a825102ce18631669bbcd1d21636398f38896d6),
  [`f95759f`](https://github.com/LaWebcapsule/d9/commit/f95759fb4af879ffb432474b626f549e2c342820),
  [`20fc79d`](https://github.com/LaWebcapsule/d9/commit/20fc79d568e80de4177bfaccffbbe23f2790914e),
  [`2db4d1d`](https://github.com/LaWebcapsule/d9/commit/2db4d1d6c4fa8339c590340bfe14f7595148b3b5)]:
  - @wbce-d9/app@11.2.0

## 12.6.1

### Patch Changes

- [#427](https://github.com/LaWebcapsule/d9/pull/427)
  [`7956e59`](https://github.com/LaWebcapsule/d9/commit/7956e594eedf194da2565f13971a5c136579ad3c) - security: `hash`
  fields are now concealed on read, like `conceal` fields, so their value is no longer stored in clear text
  (GHSA-mvv8-v4jj-g47j, CVE-2026-39943) in revisions when an item is created, and their hash is no longer returned by
  the API (GHSA-mvv8-v4jj-g47j).

- [#425](https://github.com/LaWebcapsule/d9/pull/425)
  [`7e04036`](https://github.com/LaWebcapsule/d9/commit/7e0403632d8c11d2d2bcba1b43aec432a6ed185d) - security: fields
  with the `conceal` special can no longer be used with value-returning aggregate functions (`min`,
  (GHSA-38hg-ww64-rrwc, CVE-2026-35442, GHSA-8jpw-gpr4-8cmh, CVE-2025-64748) `max`, `sum`, `avg`, …)
  (GHSA-38hg-ww64-rrwc / CVE-2026-35442) and are excluded from search (GHSA-8jpw-gpr4-8cmh / CVE-2025-64748), to prevent
  extracting their values

- [#429](https://github.com/LaWebcapsule/d9/pull/429)
  [`90fb2e7`](https://github.com/LaWebcapsule/d9/commit/90fb2e7bf0bfcc3a51071ca111c1d998cc1b7e65) - security: deleting a
  field now removes it from the permissions of its collection, so a field later created with the same
  (GHSA-9x5g-62gj-wqf2, CVE-2025-64746) name no longer inherits the deleted field's access (GHSA-9x5g-62gj-wqf2 /
  CVE-2025-64746)

- [#426](https://github.com/LaWebcapsule/d9/pull/426)
  [`3a76a3a`](https://github.com/LaWebcapsule/d9/commit/3a76a3a80f3c4d384d7a99277dca8c2a651e6209) - security: the
  OpenAPI specification served by `/server/specs/oas` now only exposes the exact running version in
  (GHSA-rmjh-cf9q-pv7q) `info.version` to admins, like `/server/info`; other users get `0.0.0-hidden`
  (GHSA-rmjh-cf9q-pv7q)

- [#424](https://github.com/LaWebcapsule/d9/pull/424)
  [`2c9fefc`](https://github.com/LaWebcapsule/d9/commit/2c9fefcb0e76d8d513cc4a33ec559cb93b9ca59d) - security: manual
  Flow triggers now require read access to the Flow and to the target collection / items (GHSA-7cvf-pxgp-42fc,
  CVE-2025-53889) (GHSA-7cvf-pxgp-42fc / CVE-2025-53889)
- Updated dependencies
  [[`d4d8aa9`](https://github.com/LaWebcapsule/d9/commit/d4d8aa999c5515b618555b25e6df914a3d2ad703)]:
  - @wbce-d9/app@11.1.0

## 12.6.0

### Minor Changes

- [#418](https://github.com/LaWebcapsule/d9/pull/418)
  [`cd9638d`](https://github.com/LaWebcapsule/d9/commit/cd9638dbf8b3f911aca3f1aaf57dca32027cf661) - security: file
  import from URL now only connects to public IP addresses, checked on every redirect hop through (GHSA-j5h6-vqc3-phqh,
  GHSA-wv3h-5fx7-966h, GHSA-xhgj-x4mj-6c93, CVE-2026-61835, CVE-2026-35409) request-filtering-agent, and follows at most
  5 redirects (GHSA-xhgj-x4mj-6c93). Importing files from private IP addresses now fails unless they are listed in the
  new `IMPORT_FILE_IP_ALLOW_LIST` (IPs or CIDR ranges).

  `IMPORT_IP_DENY_LIST`'s `0.0.0.0` entry now also denies IPv6 local interface addresses (e.g. `::1`), as documented.
  This applies to webhooks and Flows too: requests to `localhost` resolving to `::1` are now denied.

### Patch Changes

- [#414](https://github.com/LaWebcapsule/d9/pull/414)
  [`fbaca91`](https://github.com/LaWebcapsule/d9/commit/fbaca91348958934721cb67936c92ac26b97a2dc) - security: Fixed an
  open redirect in the SAML ACS endpoint: `RelayState` is now validated against the allowed login redirects
  (GHSA-qmqf-6vxq-c7f4) before redirecting, on both the success and error paths
- Updated dependencies
  [[`8a59add`](https://github.com/LaWebcapsule/d9/commit/8a59add5b9b0039cc77f0a00f0f6874a16531100)]:
  - @wbce-d9/utils@10.0.4
  - @wbce-d9/exceptions@10.0.1
  - @wbce-d9/app@11.0.1
  - @wbce-d9/extensions-sdk@10.0.5
  - @wbce-d9/storage-driver-azure@10.0.4
  - @wbce-d9/storage-driver-cloudinary@10.0.5
  - @wbce-d9/storage-driver-gcs@10.0.4
  - @wbce-d9/storage-driver-local@10.0.4
  - @wbce-d9/storage-driver-s3@10.0.4

## 12.5.11

### Patch Changes

- [#413](https://github.com/LaWebcapsule/d9/pull/413)
  [`5b79c1f`](https://github.com/LaWebcapsule/d9/commit/5b79c1f3135c5e1bd18ef1d3a7fcbe4e17e9bb6e) - security: Fixed a
  security issue (CVE-2026-35408) where responses were sent without a `Cross-Origin-Opener-Policy` header, so a
  (GHSA-8m32-p958-jg99) cross-origin page that opened the login page could keep a reference to its window and tamper
  with the SSO flow. The header is now set to `same-origin` by default and can be changed with
  `CROSS_ORIGIN_OPENER_POLICY` (`same-origin-allow-popups` or `unsafe-none`).

- [#400](https://github.com/LaWebcapsule/d9/pull/400)
  [`9ba2f5e`](https://github.com/LaWebcapsule/d9/commit/9ba2f5e287bc36e6d94dbf1c916e6f2daa066f03) - security: condition
  operation errors now only contain the path and type of each failed rule, so webhook flows returning
  (GHSA-fm3h-p9wm-h74h) the last operation data no longer leak `$env`, `$accountability` or other flow data
  (GHSA-fm3h-p9wm-h74h)

- [#411](https://github.com/LaWebcapsule/d9/pull/411)
  [`e0655b1`](https://github.com/LaWebcapsule/d9/commit/e0655b1bf7b332620e22022d116deff1b163977b) - security: Harden the
  login redirect validator against backslash and port bypasses (GHSA-f42p-ffpq-jh5c)

## 12.5.10

### Patch Changes

- [#398](https://github.com/LaWebcapsule/d9/pull/398)
  [`7f20016`](https://github.com/LaWebcapsule/d9/commit/7f20016c7de2a65f3153412362bdedec5e26833c) - security: Fixed a
  security issue where the OpenID login handler forwarded arbitrary request query parameters into the
  (GHSA-qchf-7rv9-8wmm) authorization request, allowing a caller to override server-set protocol parameters
  (`redirect_uri`, `state`, `nonce`, `code_challenge`) or inject others (`client_id`, `response_type`, `request_uri`).
  Reserved protocol parameters are now stripped from forwarded query parameters, and the remaining ones are merged
  before the server-set parameters so the latter always win. Non-protocol parameters such as Keycloak's `kc_action`
  continue to work.

## 12.5.9

### Patch Changes

- [#396](https://github.com/LaWebcapsule/d9/pull/396)
  [`0f20df6`](https://github.com/LaWebcapsule/d9/commit/0f20df670e3cb534cf571f11d348340f1cb30d68) - security: include
  role, admin/app access, share and share scope in the response cache key so cached responses are no
  (GHSA-2mh4-2jfx-3h7r) longer shared between anonymous, share and role contexts that have no user id
  (GHSA-2mh4-2jfx-3h7r)

## 12.5.8

### Patch Changes

- [#380](https://github.com/LaWebcapsule/d9/pull/380)
  [`1136ffc`](https://github.com/LaWebcapsule/d9/commit/1136ffc780684e1c49872993036344ce6f842db6) - Keep a file's title,
  description and tags when the file is replaced

- [#391](https://github.com/LaWebcapsule/d9/pull/391)
  [`25f74b2`](https://github.com/LaWebcapsule/d9/commit/25f74b2d4f92f36be688e1d05419994fb0f3a0c4) - security: assets csp
  hardening

- [#393](https://github.com/LaWebcapsule/d9/pull/393)
  [`50beac9`](https://github.com/LaWebcapsule/d9/commit/50beac94cafa1db3fe665e1ea982745721ad171e) - Pin the transitive
  `uuid` security override to `^11.1.1` so CommonJS dependencies (e.g. the MSSQL driver's `@azure/msal-node`) can still
  load it

## 12.5.7

### Patch Changes

- Updated dependencies [70ea742]
  - @wbce-d9/app@11.0.0

## 12.5.6

### Patch Changes

- b9776d5: security: fix audit alerts
- Updated dependencies [b9776d5]
  - @wbce-d9/storage-driver-cloudinary@10.0.4
  - @wbce-d9/update-check@10.0.4
  - @wbce-d9/utils@10.0.3
  - @wbce-d9/app@10.1.3
  - @wbce-d9/extensions-sdk@10.0.4
  - @wbce-d9/storage-driver-azure@10.0.3
  - @wbce-d9/storage-driver-gcs@10.0.3
  - @wbce-d9/storage-driver-local@10.0.3
  - @wbce-d9/storage-driver-s3@10.0.3

## 12.5.5

### Patch Changes

- Updated dependencies [86d6ce4]
  - @wbce-d9/app@10.1.2

## 12.5.4

### Patch Changes

- b619954: Add a new env var to disable graphql

## 12.5.3

### Patch Changes

- 01c493c: security: fix audit alerts (sanitize-html 2.17.7, nanoid 5.1.16, undici 7.29.0, dompurify 3.4.13 + transitive
  dependency overrides), and release the catalog bumps that were never published (joi 18.2.1, lodash-es 4.18.1, tmp
  0.2.7)
- Updated dependencies [01c493c]
  - @wbce-d9/app@10.1.1
  - @wbce-d9/storage-driver-cloudinary@10.0.3
  - @wbce-d9/update-check@10.0.3
  - @wbce-d9/utils@10.0.2
  - @wbce-d9/extensions-sdk@10.0.3
  - @wbce-d9/storage-driver-azure@10.0.2
  - @wbce-d9/storage-driver-gcs@10.0.2
  - @wbce-d9/storage-driver-local@10.0.2
  - @wbce-d9/storage-driver-s3@10.0.2

## 12.5.2

### Patch Changes

- c3b166a: security: fix Dependabot alerts (sharp 0.35.3 + transitive dependency overrides)

## 12.5.1

### Patch Changes

- c44b95d: qualify the `collection` scope column in many-to-any (a2o/o2a) filter and sort JOINs
- afab06b: security: fix Dependabot alerts (nodemailer 9.0.3, ws 6.2.5/8.21.1, uuid ≥11.1.1)

## 12.5.0

### Minor Changes

- 41d2185: configure (revisions|activity).item to work as a m2a (alias) field
- 41d2185: Add date_created and date_updated on directus_users table

### Patch Changes

- cc14faf: when inviting an user that doesn't exist, reload user data from db after creation
- Updated dependencies [41d2185]
- Updated dependencies [41d2185]
  - @wbce-d9/app@10.1.0

## 12.4.5

### Patch Changes

- Updated dependencies [b2847d6]
  - @wbce-d9/app@10.0.5

## 12.4.4

### Patch Changes

- Updated dependencies [1b20ba2]
  - @wbce-d9/app@10.0.4

## 12.4.3

### Patch Changes

- eeea793: Fix vulnerabilities
- Updated dependencies [eeea793]
  - @wbce-d9/storage-driver-cloudinary@10.0.2
  - @wbce-d9/update-check@10.0.2
  - @wbce-d9/app@10.0.3

## 12.4.2

### Patch Changes

- Updated dependencies [839d3c7]
  - @wbce-d9/app@10.0.2

## 12.4.1

### Patch Changes

- 205431f: Bump handlebars to 4.7.9 for security fix
- Updated dependencies [205431f]
  - @wbce-d9/app@10.0.1

## 12.4.0

### Minor Changes

- b0cf593: Increment openid-client version.

## 12.3.0

### Minor Changes

- 92162bc: Enable multi-tabs sessions
- b1da816: Change the default config for the oauth2 cookie
- 92162bc: Enable multi-tabs session
- 2787990: Add "system-only" fields

### Patch Changes

- cdd19fe: Properly count alias array length in validate payload
- 57db0c9: Update qs version
- 5a896e5: Rebrand Directus to d9: update docs, logos, sidebar loader, and fix broken CDN image references
- 6d89f94: Fix getIPFromReq to safely handle undefined IP values by returning an empty string instead of throwing an
  error
- Updated dependencies [5a896e5]
- Updated dependencies [6310473]
  - @wbce-d9/app@10.0.0

## 12.2.0

### Minor Changes

- 9a3d8e7: Add QS_ARRAY_LIMIT & QS_PARAMETER_LIMIT env variables and upate qs to 6.14.1

### Patch Changes

- 1f4d43f: Bump lodash-es from 4.17.21 to 4.17.23
- Updated dependencies [c1ae2c0]
- Updated dependencies [b830a2e]
- Updated dependencies [b830a2e]
- Updated dependencies [1f4d43f]
- Updated dependencies [df9b144]
  - @wbce-d9/app@9.35.1
  - @wbce-d9/storage-driver-cloudinary@10.0.1
  - @wbce-d9/utils@10.0.1
  - @wbce-d9/extensions-sdk@10.0.2
  - @wbce-d9/storage-driver-azure@10.0.1
  - @wbce-d9/storage-driver-gcs@10.0.1
  - @wbce-d9/storage-driver-local@10.0.1
  - @wbce-d9/storage-driver-s3@10.0.1

## 12.1.0

### Minor Changes

- 3eb24d9: Add MAX_ITEMS_PER_QUERY, maximum number of items allowed when querying relational field
- 18cfe9c: Add a way to define check constraints through api and web app

### Patch Changes

- 3eb24d9: Bump qs from 6.11.1 to 6.14.1
- Updated dependencies [3eb24d9]
- Updated dependencies [3eb24d9]
- Updated dependencies [18cfe9c]
  - @wbce-d9/app@9.35.0
  - @wbce-d9/update-check@10.0.1
  - @wbce-d9/exceptions@10.0.0
  - @wbce-d9/extensions-sdk@10.0.1
  - @wbce-d9/utils@10.0.0

## 12.0.6

### Patch Changes

- cb6e010: fix regexp in getSharedDependency.

## 12.0.5

### Patch Changes

- 853cc61: Bump auth0/node-jws to 3.2.3
- 853cc61: Bump node-forge to 1.3.2

## 12.0.4

### Patch Changes

- fae5aba: Bump nodemailer from 7.0.7 to 7.0.11

## 12.0.3

### Patch Changes

- Updated dependencies [a020496]
  - @wbce-d9/app@9.34.0

## 12.0.2

### Patch Changes

- 7a257b0: Bump js-yaml to 4.1.1
- 7a257b0: Fix OpenID login failure caused by mismatched redirect URI

## 12.0.1

### Patch Changes

- 3e418cf: Add redirect on login or on redirect uri OpenID error
- Updated dependencies [3e418cf]
  - @wbce-d9/app@9.33.8

## 12.0.0

### Major Changes

- a561d87: Migrate to Node.js 22 runtime

### Patch Changes

- Updated dependencies [a561d87]
  - @wbce-d9/storage-driver-cloudinary@10.0.0
  - @wbce-d9/storage-driver-azure@10.0.0
  - @wbce-d9/storage-driver-local@10.0.0
  - @wbce-d9/storage-driver-gcs@10.0.0
  - @wbce-d9/storage-driver-s3@10.0.0
  - @wbce-d9/extensions-sdk@10.0.0
  - @wbce-d9/update-check@10.0.0
  - @wbce-d9/exceptions@10.0.0
  - @wbce-d9/constants@10.0.0
  - @wbce-d9/storage@10.0.0
  - @wbce-d9/schema@10.0.0
  - @wbce-d9/utils@10.0.0
  - @wbce-d9/app@9.33.7

## 11.1.6

### Patch Changes

- b1a0105: fix mailjet and ses compatibility

## 11.1.5

### Patch Changes

- bdcd952: Security update change, manual and dependabot updates
- Updated dependencies [bdcd952]
  - @wbce-d9/app@9.33.6
  - @wbce-d9/extensions-sdk@9.27.4
  - @wbce-d9/storage-driver-azure@9.26.10
  - @wbce-d9/storage-driver-cloudinary@9.27.3
  - @wbce-d9/storage-driver-gcs@9.26.10
  - @wbce-d9/storage-driver-local@9.26.10
  - @wbce-d9/storage-driver-s3@9.26.12
  - @wbce-d9/update-check@9.28.1
  - @wbce-d9/utils@9.29.3

## 11.1.4

### Patch Changes

- 0cc629f: Bump dependencies
- Updated dependencies [0cc629f]
  - @wbce-d9/app@9.33.5

## 11.1.3

### Patch Changes

- 49466be: Display directus version instead of api version
- Updated dependencies [49466be]
  - @wbce-d9/app@9.33.4

## 11.1.2

### Patch Changes

- 3e74c9e: Add transversal session_id for activity audit
- Updated dependencies [3e74c9e]
  - @wbce-d9/app@9.33.3
  - @wbce-d9/exceptions@9.26.4
  - @wbce-d9/extensions-sdk@9.27.3
  - @wbce-d9/utils@9.29.2

## 11.1.1

### Patch Changes

- 0d32bf9: Fix Token Expired Exception

## 11.1.0

### Minor Changes

- da7e17f: Limit access token to GET assets in cookies

## 11.0.8

### Patch Changes

- 6085327: Bump form-data from 4.0.0 to 4.0.4

## 11.0.7

### Patch Changes

- d4be10c: Fix SSRF Loopback IP filter bypass

## 11.0.6

### Patch Changes

- Updated dependencies [f907b36]
  - @wbce-d9/utils@9.29.2
  - @wbce-d9/app@9.33.2
  - @wbce-d9/extensions-sdk@9.27.2
  - @wbce-d9/storage-driver-azure@9.26.9
  - @wbce-d9/storage-driver-cloudinary@9.27.2
  - @wbce-d9/storage-driver-gcs@9.26.9
  - @wbce-d9/storage-driver-local@9.26.9
  - @wbce-d9/storage-driver-s3@9.26.11

## 11.0.5

### Patch Changes

- 645ef51: Bump dependencies to fix security alerts
- Updated dependencies [645ef51]
  - @wbce-d9/specs@9.26.5
  - @wbce-d9/storage-driver-cloudinary@9.27.1

## 11.0.4

### Patch Changes

- 3786de8: fix url to be bypassed by catch

## 11.0.3

### Patch Changes

- c71b9d5: Bump samlify from 2.8.10 to 2.10.0

## 11.0.2

### Patch Changes

- 4b4b098: Fix: Run Script Operation Not Executing in Directus Flows

## 11.0.1

### Patch Changes

- da7afa2: Bump xml-crypto

## 11.0.0

### Major Changes

- 03314e1: Switched from 'vm2 'to 'isolated-vm' to sandbox the "Run Script" functionality in Flows

  ## Breaking change

  ### Removed Support for Custom NPM Modules in the "Run Script" Operation in Flows

  Previously, Directus used vm2 to execute code in Run Script operations within Flows. However, vm2 is now unmaintained
  and has critical security vulnerabilities that could allow sandbox escapes, potentially compromising the host machine.
  To ensure a secure execution environment, we have migrated to isolated-vm.

  If your script requires a third-party library, you will need to create a custom operation extension.

### Patch Changes

- Updated dependencies [03314e1]
  - @wbce-d9/app@9.33.0

## 10.6.0

### Minor Changes

- 40644e2: npm security updates

### Patch Changes

- Updated dependencies [40644e2]
  - @wbce-d9/update-check@9.28.0
  - @wbce-d9/app@9.32.0
  - @wbce-d9/extensions-sdk@9.27.1
  - @wbce-d9/exceptions@9.26.4
  - @wbce-d9/utils@9.29.1

## 10.5.0

### Minor Changes

- af89302: npm security updates

### Patch Changes

- Updated dependencies [af89302]
  - @wbce-d9/storage-driver-cloudinary@9.27.0
  - @wbce-d9/extensions-sdk@9.27.0
  - @wbce-d9/update-check@9.27.0
  - @wbce-d9/constants@9.28.0
  - @wbce-d9/app@9.31.0
  - @wbce-d9/utils@9.29.1
  - @wbce-d9/storage-driver-azure@9.26.8
  - @wbce-d9/storage-driver-gcs@9.26.8
  - @wbce-d9/storage-driver-local@9.26.8
  - @wbce-d9/storage-driver-s3@9.26.10

## 10.4.0

### Minor Changes

- 91ab5d6: fix security vulnerabilies and authentification issues

### Patch Changes

- Updated dependencies [91ab5d6]
  - @wbce-d9/app@9.30.0
  - @wbce-d9/constants@9.27.0
  - @wbce-d9/utils@9.29.0
  - @wbce-d9/extensions-sdk@9.26.7
  - @wbce-d9/exceptions@9.26.4
  - @wbce-d9/storage-driver-azure@9.26.7
  - @wbce-d9/storage-driver-cloudinary@9.26.7
  - @wbce-d9/storage-driver-gcs@9.26.7
  - @wbce-d9/storage-driver-local@9.26.7
  - @wbce-d9/storage-driver-s3@9.26.9

## 10.3.1

### Patch Changes

- b59e970: npm security updates
- Updated dependencies [b59e970]
  - @wbce-d9/app@9.29.1
  - @wbce-d9/constants@9.26.4
  - @wbce-d9/exceptions@9.26.4
  - @wbce-d9/extensions-sdk@9.26.6
  - @wbce-d9/schema@9.26.4
  - @wbce-d9/specs@9.26.4
  - @wbce-d9/storage@9.26.4
  - @wbce-d9/storage-driver-azure@9.26.6
  - @wbce-d9/storage-driver-cloudinary@9.26.6
  - @wbce-d9/storage-driver-gcs@9.26.6
  - @wbce-d9/storage-driver-local@9.26.6
  - @wbce-d9/storage-driver-s3@9.26.8
  - @wbce-d9/update-check@9.26.4
  - @wbce-d9/utils@9.28.1

## 10.3.0

### Minor Changes

- fcf6cf4: Empty realease to update d9 version

## 10.2.0

### Minor Changes

- bce4637: Make patitionned optional

## 10.1.0

### Minor Changes

- 4d186ff: This pull request introduces the "Partitioned" tag for the sessions cookie to prevent it from being treated
  as a third-party cookie by browsers. Additionally, it adds an environment variable REFRESH_TOKEN_COOKIE_PARTITIONED
  which can be set to false to deactivate this feature.

## 10.0.0

### Major Changes

- 65185c3: Refactored and fixed Oauth and OpendId flows

### Minor Changes

- 65185c3: Revoke tokens on sessions logout for OpenId SSO

## 9.29.0

### Minor Changes

- 41a3210: Revoke tokens on sessions logout for OpenId SSO

## 9.28.0

### Minor Changes

- 7255037: Fix openid connector for keycloack
- 6d7f40e: fix cache compression

### Patch Changes

- Updated dependencies [9d909a7]
  - @wbce-d9/app@9.29.0

## 9.27.0

### Minor Changes

- 7c1b7c7: Fix M2M panel visualization for collections

### Patch Changes

- Updated dependencies [7c1b7c7]
  - @wbce-d9/utils@9.28.0
  - @wbce-d9/app@9.28.0
  - @wbce-d9/extensions-sdk@9.26.5
  - @wbce-d9/storage-driver-azure@9.26.5
  - @wbce-d9/storage-driver-cloudinary@9.26.5
  - @wbce-d9/storage-driver-gcs@9.26.5
  - @wbce-d9/storage-driver-local@9.26.5
  - @wbce-d9/storage-driver-s3@9.26.7

## 9.26.7

### Patch Changes

- Updated dependencies
  - @wbce-d9/app@9.27.0

## 9.26.6

### Patch Changes

- 5998365: update aws-sdk
- Updated dependencies [5998365]
  - @wbce-d9/storage-driver-s3@9.26.6

## 9.26.5

### Patch Changes

- b2b739e: update aws-sdk
- Updated dependencies [b2b739e]
  - @wbce-d9/storage-driver-s3@9.26.5

## 9.26.4

### Patch Changes

- Updated dependencies [9740cc5]
  - @wbce-d9/utils@9.27.0
  - @wbce-d9/app@9.26.4
  - @wbce-d9/extensions-sdk@9.26.4
  - @wbce-d9/storage-driver-azure@9.26.4
  - @wbce-d9/storage-driver-cloudinary@9.26.4
  - @wbce-d9/storage-driver-gcs@9.26.4
  - @wbce-d9/storage-driver-local@9.26.4
  - @wbce-d9/storage-driver-s3@9.26.4

## 9.26.3

### Patch Changes

- f1b4684: change package organization
- Updated dependencies [f1b4684]
  - @wbce-d9/storage-driver-cloudinary@9.26.3
  - @wbce-d9/storage-driver-azure@9.26.3
  - @wbce-d9/storage-driver-local@9.26.3
  - @wbce-d9/storage-driver-gcs@9.26.3
  - @wbce-d9/storage-driver-s3@9.26.3
  - @wbce-d9/extensions-sdk@9.26.3
  - @wbce-d9/update-check@9.26.3
  - @wbce-d9/exceptions@9.26.3
  - @wbce-d9/constants@9.26.3
  - @wbce-d9/storage@9.26.3
  - @wbce-d9/schema@9.26.3
  - @wbce-d9/specs@9.26.3
  - @wbce-d9/utils@9.26.3
  - @wbce-d9/app@9.26.3

## 9.26.2

### Patch Changes

- 973f4bb: update packages
- Updated dependencies [973f4bb]
  - @wbce-d9/app@9.26.2
  - @wbce-d9/constants@9.26.2
  - @wbce-d9/exceptions@9.26.2
  - @wbce-d9/extensions-sdk@9.26.2
  - @wbce-d9/schema@9.26.2
  - @wbce-d9/specs@9.26.2
  - @wbce-d9/storage@9.26.2
  - @wbce-d9/storage-driver-azure@9.26.2
  - @wbce-d9/storage-driver-cloudinary@9.26.2
  - @wbce-d9/storage-driver-gcs@9.26.2
  - @wbce-d9/storage-driver-local@9.26.2
  - @wbce-d9/storage-driver-s3@9.26.2
  - @wbce-d9/update-check@9.26.2
  - @wbce-d9/utils@9.26.2

## 9.26.1

### Patch Changes

- 9e4a63a: @directus9
- Updated dependencies [9e4a63a]
  - @wbce-d9/storage-driver-cloudinary@9.26.1
  - @wbce-d9/storage-driver-azure@9.26.1
  - @wbce-d9/storage-driver-local@9.26.1
  - @wbce-d9/storage-driver-gcs@9.26.1
  - @wbce-d9/storage-driver-s3@9.26.1
  - @wbce-d9/extensions-sdk@9.26.1
  - @wbce-d9/update-check@9.26.1
  - @wbce-d9/exceptions@9.26.1
  - @wbce-d9/constants@9.26.1
  - @wbce-d9/storage@9.26.1
  - @wbce-d9/schema@9.26.1
  - @wbce-d9/specs@9.26.1
  - @wbce-d9/utils@9.26.1
  - @wbce-d9/app@9.26.1

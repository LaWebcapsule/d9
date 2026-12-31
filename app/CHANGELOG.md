# @wbce-d9/app

## 11.5.4

### Patch Changes

- [#508](https://github.com/LaWebcapsule/d9/pull/508)
  [`19c05b9`](https://github.com/LaWebcapsule/d9/commit/19c05b9dc6558f2ea4b71caa38d5b18445148106) - Upgraded
  `@turf/meta` to 7.4.0 and `mitt` to 3.0.1, whose package exports ship their type declarations, needed for the
  TypeScript 6 upgrade

## 11.5.3

### Patch Changes

- Updated dependencies []:
  - @wbce-d9/composables@10.0.8

## 11.5.2

### Patch Changes

- [#558](https://github.com/LaWebcapsule/d9/pull/558)
  [`de76585`](https://github.com/LaWebcapsule/d9/commit/de765851b2272e423c0f4d64e67757178321855a) - security: bump
  dompurify to 3.5.1 (GHSA-hrxw-jjj6-2g2j / CVE-2026-144292, GHSA-qm7q-q8h9-jg8q / CVE-2026-140391)

- [#558](https://github.com/LaWebcapsule/d9/pull/558)
  [`de76585`](https://github.com/LaWebcapsule/d9/commit/de765851b2272e423c0f4d64e67757178321855a) - security: bump
  vue-i18n and @intlify/core-base to 11.4.29 (GHSA-9qc3-h48f-7h96 / CVE-2026-144408, GHSA-786j-gfwp-vhm5 /
  CVE-2026-144406)

- [#557](https://github.com/LaWebcapsule/d9/pull/557)
  [`d5dfa2f`](https://github.com/LaWebcapsule/d9/commit/d5dfa2f6588483d0de5caa530de87cf4cf6166d7) - Fixed "Download Page
  as CSV", which did nothing since the alias fields rework: relational values are now read from their alias in the table
  layout, and from their field key in the cards, calendar and map layouts

## 11.5.1

### Patch Changes

- [#552](https://github.com/LaWebcapsule/d9/pull/552)
  [`fb931fe`](https://github.com/LaWebcapsule/d9/commit/fb931fe15f60f7fe69a775114db0c8d0c7d2234c) - security: Fixed
  stored cross-site scripting through the project color (GHSA-788p-cvgf-q973): the app wrote `project_color` unescaped
  into the markup of its generated favicon. The favicon now only uses a hex color, from the project color or else from
  `--primary`, and falls back to the default purple otherwise. The login page applies the same rule before deriving its
  colors, so an invalid color no longer breaks it. The `project_color` system field also gets a validation rule, so
  saving the settings with a `project_color` that isn't a hex color (`#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa`) is
  refused.

- [#554](https://github.com/LaWebcapsule/d9/pull/554)
  [`395ce45`](https://github.com/LaWebcapsule/d9/commit/395ce45bca21c38b0506143abd55439c96a5f1d2) - security: the
  recommended app permissions no longer let a role change the creator or the shared item of its shares
  (GHSA-7h45-q5jx-7r87, CVE-2026-129239, CVE-2025-24353, GHSA-475w-4rwx-54gv) (GHSA-7h45-q5jx-7r87 / CVE-2026-129239).
  Existing roles are not updated: the role page shows a warning when a role is affected, with the steps to fix it.

  The recommended create permission of shares no longer includes the fields set by the system (id, times_used,
  date_created, user_created).

## 11.5.0

### Minor Changes

- [#524](https://github.com/LaWebcapsule/d9/pull/524)
  [`2138dc1`](https://github.com/LaWebcapsule/d9/commit/2138dc1f229351b31d738c351714d011409e9f61) - Markdown interface:
  new Rich text editing mode (default) that still stores markdown; new Editing mode option.

## 11.4.1

### Patch Changes

- [#521](https://github.com/LaWebcapsule/d9/pull/521)
  [`de0b57b`](https://github.com/LaWebcapsule/d9/commit/de0b57b5202996b601730b3e48358666afefec1a) - String fields now
  accept the case-insensitive `ieq` filter operator in REST and GraphQL, the filter builder offers it, and validation
  rules using it are enforced.
- Updated dependencies []:
  - @wbce-d9/composables@10.0.7

## 11.4.0

### Minor Changes

- [#499](https://github.com/LaWebcapsule/d9/pull/499)
  [`da52f9f`](https://github.com/LaWebcapsule/d9/commit/da52f9fc57205bbb2e5594b6b3ab18d9ff240f62) - Added Live Preview,
  ported from Directus 10.2 (GPLv3): set a Preview URL template in a collection's settings to show the item's page of
  your website next to the item form, or in a separate window. The preview reloads on save, and only `http(s)` URLs are
  previewed. `{{$lang}}` in the Preview URL inserts the language being edited in the item's translations field.

- [#504](https://github.com/LaWebcapsule/d9/pull/504)
  [`106f4e4`](https://github.com/LaWebcapsule/d9/commit/106f4e4a0df0272c26e601f920e9b69541cad05c) - security: upgrade
  vue-i18n from 9 to 11 (GHSA-83rm-6c8r-g728 / CVE-2026-118257, GHSA-8rc2-428q-7ww3 / CVE-2026-118256)

  App extensions share the app's vue-i18n: an extension calling `tc` or `$tc`, removed in vue-i18n 11, must call `t`
  with the plural count instead. A translation that can't be compiled, such as one containing an email address, is still
  shown as is.

### Patch Changes

- [#502](https://github.com/LaWebcapsule/d9/pull/502)
  [`9ff7fbf`](https://github.com/LaWebcapsule/d9/commit/9ff7fbfc482718d108487dbdd74e0ecc2da4fe91) - security: upgrade
  the WYSIWYG editor to TinyMCE 8.10.1 (GHSA-mf2p-h6hf-fcwm / CVE-2026-116675)

  TinyMCE 8 sanitizes content more strictly: HTML comments that contain tags and attributes with HTML-like values may be
  removed when content is opened in the editor.

- Updated dependencies []:
  - @wbce-d9/composables@10.0.6

## 11.3.1

### Patch Changes

- [#473](https://github.com/LaWebcapsule/d9/pull/473)
  [`be77810`](https://github.com/LaWebcapsule/d9/commit/be7781069ea8af02a7d77b7fa6bd089f7254a107) - Optimize the
  animated crystal background on public pages by caching rendered crystals, capping rendering at 60 FPS, coalescing
  resize updates and pausing the animation while it is not visible.

## 11.3.0

### Minor Changes

- [#456](https://github.com/LaWebcapsule/d9/pull/456)
  [`b7af94f`](https://github.com/LaWebcapsule/d9/commit/b7af94f7d1efcc7d8c7cd796a949eddf509a2c90) - security: Upgrade
  Vue from 3.2 to 3.5. App extensions can now use the Vue 3.3 to 3.5 APIs (such as `defineModel` or `useTemplateRef`);
  an extension that uses them needs this version of the app.

### Patch Changes

- [#452](https://github.com/LaWebcapsule/d9/pull/452)
  [`36afd9d`](https://github.com/LaWebcapsule/d9/commit/36afd9dba10a3ccc895d49829191d8bbce710eca) - security: bump axios
  to 1.20.0 and dompurify to 3.4.17 (GHSA-3pq3-5fj3-cg6v / CVE-2026-101898, GHSA-44g4-m2mj-wpvx / CVE-2026-101899,
  GHSA-4hqw-qxg8-jxx2 / CVE-2026-101900, GHSA-542g-h47m-68v8 / CVE-2026-101901, GHSA-9fr6-4gfg-395g / CVE-2026-101902,
  GHSA-c29m-xwm3-cm6r / CVE-2026-101903, GHSA-j8rh-479h-cp32 / CVE-2026-101904, GHSA-m8m8-qj5v-23w3 / CVE-2026-101905,
  GHSA-mghh-pgcx-3jjj / CVE-2026-101906, GHSA-r4gj-5m52-g5wh / CVE-2026-101907, GHSA-vh66-26gq-q6x8 / CVE-2026-101908,
  GHSA-x97p-jq2g-jp4f / CVE-2026-101909, GHSA-6688-9rhm-gjv2, GHSA-p98j-92pf-mc4p)

- [#443](https://github.com/LaWebcapsule/d9/pull/443)
  [`d0e4fc0`](https://github.com/LaWebcapsule/d9/commit/d0e4fc0dfb66ccaa8238ed609576dc24bbd788d7) - security: the
  recommended app permissions no longer let a role choose the role of its shares, which now defaults to the
  (GHSA-pmf4-v838-29hg, CVE-2025-24353) creator's role (GHSA-pmf4-v838-29hg / CVE-2025-24353)

  **Fixing existing roles**: upgrading doesn't change the permissions of existing roles. The role page in the app shows
  a warning when a role can still choose the role of its shares; if the warning doesn't show on any role, there is
  nothing to fix. Otherwise, for each role showing it, in Settings > Roles & Permissions > _role_ > System Collections >
  Shares:

  1. Create: in Field Permissions, uncheck `role`. In Field Presets, set `{ "role": "$CURRENT_ROLE" }`, so that a share
     is accessed with the role of its creator
  2. Update: in Field Permissions, uncheck `role`

  Alternatively, for roles with app access, "Reset System Permissions to: Recommended Defaults" applies the fixed
  permissions, but overwrites any custom permission on system collections of that role.

  Then, as an admin, check the existing shares
  (`GET /shares?fields=id,collection,item,role,user_created.email,user_created.role&limit=-1`) and delete those whose
  role differs from the role of their creator, or set it to the creator's role.

- Updated dependencies
  [[`b7af94f`](https://github.com/LaWebcapsule/d9/commit/b7af94f7d1efcc7d8c7cd796a949eddf509a2c90)]:
  - @wbce-d9/composables@10.0.5

## 11.2.0

### Minor Changes

- [#447](https://github.com/LaWebcapsule/d9/pull/447)
  [`490e25e`](https://github.com/LaWebcapsule/d9/commit/490e25e6a1577514c097da123e74ab2f55a8968c) - The default art of
  the login and other public pages is now an animated "crystal" background tinted with the project color, instead of the
  static waves. A custom public background set in Settings still replaces it, and the animation stays still for users
  who prefer reduced motion.

- [#445](https://github.com/LaWebcapsule/d9/pull/445)
  [`2db4d1d`](https://github.com/LaWebcapsule/d9/commit/2db4d1d6c4fa8339c590340bfe14f7595148b3b5) - Clicking the empty
  area below the sections of the open sidebar now closes it, as clicking the closed sidebar opens it. A thin line marks
  where that area starts.

- [#434](https://github.com/LaWebcapsule/d9/pull/434)
  [`20fc79d`](https://github.com/LaWebcapsule/d9/commit/20fc79d568e80de4177bfaccffbbe23f2790914e) - The resizable edge
  of the navigation panel now shows a small grip, so it can be found without hovering. On hover (after the same short
  delay as before) and while dragging, the grip and a thinner 2px line light up in the primary color.

- [#445](https://github.com/LaWebcapsule/d9/pull/445)
  [`2db4d1d`](https://github.com/LaWebcapsule/d9/commit/2db4d1d6c4fa8339c590340bfe14f7595148b3b5) - The sidebar on the
  right can now be resized from its left edge, like the navigation panel: drag between 150px and the room left for the
  page, double-click to reset to 280px; the width is remembered per browser. Dragging it further toward the window edge
  closes it. Its edge shows the same grip as the navigation panel. The navigation panel can now also be made narrower,
  down to 150px (its default stays 220px).

### Patch Changes

- [#433](https://github.com/LaWebcapsule/d9/pull/433)
  [`aba4181`](https://github.com/LaWebcapsule/d9/commit/aba4181682b087ffc0909cc355e4676572d8fa6c) - Fixed the sidebar
  showing every section collapsed after navigating to another page while it was open. The first section (usually
  "Information") is now shown open right away, without the expand animation.

- [#446](https://github.com/LaWebcapsule/d9/pull/446)
  [`0a82510`](https://github.com/LaWebcapsule/d9/commit/0a825102ce18631669bbcd1d21636398f38896d6) - Header action
  buttons no longer collapse behind an expand button on every window narrower than 960px. They now collapse only when
  they would take more than half of the header width, which stays reserved for the title.

- [#449](https://github.com/LaWebcapsule/d9/pull/449)
  [`f95759f`](https://github.com/LaWebcapsule/d9/commit/f95759fb4af879ffb432474b626f549e2c342820) - Fixed the header
  action buttons collapsing in a band of window widths just above 600px and expanding again below it. Only the buttons
  are now compared with half of the header width, so they collapse at a single window width.

## 11.1.0

### Minor Changes

- [#432](https://github.com/LaWebcapsule/d9/pull/432)
  [`d4d8aa9`](https://github.com/LaWebcapsule/d9/commit/d4d8aa999c5515b618555b25e6df914a3d2ad703) - The Project Color
  from Settings is now the primary color of the whole admin UI (buttons, links, toggles, focus rings, selections), not
  only of the logo and favicon. `--primary` and its shades are derived from it with CSS `color-mix()`, using the same
  mixing rules as the built-in palette, in the light and dark themes. Without a project color, or in browsers without
  `color-mix()`, the built-in purple palette is used as before.

## 11.0.1

### Patch Changes

- Updated dependencies []:
  - @wbce-d9/composables@10.0.4

## 11.0.0

### Major Changes

- 70ea742: security: upgrade maplibre-gl from 1.15.3 to 6.11.2 (GHSA-jrc7-96c5-q579). Maps now require WebGL2 (no longer
  displayed on Safari 14 and older or legacy Android browsers). mapbox:// basemaps are resolved through transformRequest
  and map controls are restyled for the maplibregl- class names.

## 10.1.3

### Patch Changes

- @wbce-d9/composables@10.0.3

## 10.1.2

### Patch Changes

- 86d6ce4: security: upgrade storybook 7 -> 8.6.18 to drop the vulerable 'extract-zip' dependecy (CVE-2026-56876)

## 10.1.1

### Patch Changes

- 01c493c: security: fix audit alerts (sanitize-html 2.17.7, nanoid 5.1.16, undici 7.29.0, dompurify 3.4.13 + transitive
  dependency overrides), and release the catalog bumps that were never published (joi 18.2.1, lodash-es 4.18.1, tmp
  0.2.7)
- Updated dependencies [01c493c]
  - @wbce-d9/composables@10.0.2

## 10.1.0

### Minor Changes

- 41d2185: configure (revisions|activity).item to work as a m2a (alias) field
- 41d2185: Add date_created and date_updated on directus_users table

## 10.0.5

### Patch Changes

- b2847d6: Bump vite

## 10.0.4

### Patch Changes

- 1b20ba2: Bump deps

## 10.0.3

### Patch Changes

- eeea793: Fix vulnerabilities

## 10.0.2

### Patch Changes

- 839d3c7: Bump happy-dom to 20.8.9 for security fix

## 10.0.1

### Patch Changes

- 205431f: Bump handlebars to 4.7.9 for security fix

## 10.0.0

### Major Changes

- 6310473: Rebrand Directus 9 to d9 by La Webcapsule: new branding, logos, updated documentation site
  (d9.webcapsule.io), and OpenID client fixes

### Patch Changes

- 5a896e5: Rebrand Directus to d9: update docs, logos, sidebar loader, and fix broken CDN image references

## 9.35.1

### Patch Changes

- c1ae2c0: Bump lodash from 4.17.21 to 4.17.23
- b830a2e: Update @fullcalendar packages
- Updated dependencies [1f4d43f]
  - @wbce-d9/composables@10.0.1

## 9.35.0

### Minor Changes

- 18cfe9c: Add a way to define check constraints through api and web app

### Patch Changes

- 3eb24d9: Bump storybook from 7.0.6 to 7.6.21
  - @wbce-d9/composables@10.0.0

## 9.34.0

### Minor Changes

- a020496: When creating new collection, default id is uuid

## 9.33.8

### Patch Changes

- 3e418cf: Bump happy-dom to 20.0.2

## 9.33.7

### Patch Changes

- Updated dependencies [a561d87]
  - @wbce-d9/composables@10.0.0

## 9.33.6

### Patch Changes

- bdcd952: Security update change, manual and dependabot updates
- Updated dependencies [bdcd952]
  - @wbce-d9/composables@9.29.2

## 9.33.5

### Patch Changes

- 0cc629f: Bump dependencies

## 9.33.4

### Patch Changes

- 49466be: Display directus version instead of api version

## 9.33.3

### Patch Changes

- 3e74c9e: Add transversal session_id for activity audit
  - @wbce-d9/composables@9.29.1

## 9.33.2

### Patch Changes

- @wbce-d9/composables@9.29.1

## 9.33.1

### Patch Changes

- 0a073d4: Bump vite from 4.5.6 to 4.5.10

## 9.33.0

### Minor Changes

- 03314e1: Switched from vm2 to isolated-vm to sandbox the "Run Script" functionality in Flows

## 9.32.0

### Minor Changes

- 40644e2: npm security updates

### Patch Changes

- Updated dependencies [40644e2]
  - @wbce-d9/composables@9.29.0

## 9.31.0

### Minor Changes

- af89302: npm security updates

### Patch Changes

- Updated dependencies [af89302]
  - @wbce-d9/composables@9.28.0

## 9.30.0

### Minor Changes

- 91ab5d6: fix security vulnerabilies and authentification issues

### Patch Changes

- @wbce-d9/composables@9.27.2

## 9.29.1

### Patch Changes

- b59e970: npm security updates
- Updated dependencies [b59e970]
  - @wbce-d9/composables@9.27.1

## 9.29.0

### Minor Changes

- 9d909a7: Cosmetic change on presets panel

## 9.28.0

### Minor Changes

- 7c1b7c7: Fix M2M panel visualization for collections

### Patch Changes

- Updated dependencies [7c1b7c7]
  - @wbce-d9/composables@9.27.0

## 9.27.0

### Minor Changes

- Added bookmark support for users module

## 9.26.4

### Patch Changes

- @wbce-d9/composables@9.26.4

## 9.26.3

### Patch Changes

- f1b4684: change package organization
- Updated dependencies [f1b4684]
  - @wbce-d9/composables@9.26.3

## 9.26.2

### Patch Changes

- 973f4bb: update packages
- Updated dependencies [973f4bb]
  - @wbce-d9/composables@9.26.2

## 9.26.1

### Patch Changes

- 9e4a63a: @directus9
- Updated dependencies [9e4a63a]
  - @wbce-d9/composables@9.26.1

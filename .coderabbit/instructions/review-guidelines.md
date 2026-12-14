---
id: d9-review-guidelines
name: d9 review guidelines
---

Check these patterns first: they are issues from real use-cases.

1. Fix the pattern if possible: when fixing an unsafe construct, fix every other occurrence of it in the codebase.
2. Permissions through ItemsService: read and write through ItemsService (or the collection's own service), because d9 permissions can also be enforced by hooks.
3. Permission checks first: check access before any validation, write, notification or email, and don't let error messages or timing reveal whether an item or field exists.
4. Strict input: reject invalid values instead of correcting them, and return an error instead of a 200 when part of a request can't be honoured.
5. Same transaction: perform checks inside the transaction that performs the write.
6. Escape for the context: use an allow-list format with a safe fallback for values placed in CSS, SVG or innerHTML.
7. Survive bad stored data: never let invalid values already in the database crash rendering.
8. Every relation type: handle m2o, o2m, m2m, m2a and translations with getRelationType, and don't assume loaded objects include their primary key.
9. App and API agree: never let the app send what the API rejects.
10. Opt-in behaviour: make new behaviour in global components opt-in, so extensions keep working.
11. Reuse before adding: use existing helpers and services, and avoid names that clash with existing d9 concepts.
12. Scope documented: state the feature's limitations in the docs.

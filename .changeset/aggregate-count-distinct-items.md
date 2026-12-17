---
'@wbce-d9/api': patch
---

`aggregate` and `groupBy` queries, and the `count()` function on a to-many field, now count each item once instead of
once per joined row when the filter or the role's permission crosses a to-many relation. `count()` no longer fails with
an ambiguous column error when the permission on the related collection joins that collection again.

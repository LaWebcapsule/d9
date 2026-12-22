---
'@wbce-d9/api': patch
---

`aggregate` and `groupBy` queries now count each item once instead of once per joined row when the filter or the role's
permission crosses a to-many relation, unless the query is also sorted by a field of a to-many relation. The `count()`
function on a to-many field now counts each related item once when the permission on the related collection crosses a
to-many relation, and no longer fails with an ambiguous column error when that permission joins the related collection
again. A collection named `inner` can now be read with a filter or sort across a to-many relation.

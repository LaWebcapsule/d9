---
'@wbce-d9/api': minor
---

security: an aliased field with the "conceal" or "hash" special could be returned unmasked when a relation had its own
aliases in `deep`, or through an alias of the query used in a related collection (GHSA-x5h9-gjch-p4pc). Aliases now only
apply to the level where they are defined.

Breaking: an alias of the query no longer applies to the fields of a related collection. Use the `_alias` of the
relation in `deep` instead: `fields=author.n&deep[author][_alias][n]=name`.

---
'@wbce-d9/api': patch
---

security: fixed aliased fields with the "conceal" or "hash" special returned unmasked (GHSA-x5h9-gjch-p4pc). This
happened when a relation had its own aliases in `deep`, or through an alias of the query used in a related collection.
Aliases now only apply to the level where they are defined: use the `_alias` of the relation in `deep` instead, f.e.
`fields=author.n&deep[author][_alias][n]=name`.

---
'@wbce-d9/api': patch
---

Validating a batch of items no longer modifies the permission shared by the request, so every item is checked against
the role's own validation rule.

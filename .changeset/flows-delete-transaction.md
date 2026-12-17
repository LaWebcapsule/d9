---
'@wbce-d9/api': patch
---

A refused request no longer leaves side effects behind (GHSA-mc26-xjjg-h6mv): deleting a flow without permission no
longer detaches its operations from each other, deleting a user without permission no longer clears the sender of their
notifications, and a refused comment no longer notifies or emails the users it mentions. A mention on a missing item no
longer notifies anyone, admins included, and mentioning a user the author can't see refuses the comment with `403`

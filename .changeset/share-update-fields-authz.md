---
'@wbce-d9/app': patch
---

security: the recommended app permissions no longer let a role change the creator or the shared item of its shares
(GHSA-7h45-q5jx-7r87 / CVE-2026-129239). Existing roles are not updated: the role page shows a warning when a role is
affected, with the steps to fix it.

The recommended create permission of shares no longer includes the fields set by the system (id, times_used,
date_created, user_created).

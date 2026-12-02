---
'@wbce-d9/api': patch
---

Escaped the project name, color, logo and URL in the bundled mail templates (GHSA-788p-cvgf-q973), so a project setting
can no longer inject markup into the emails sent by d9. The `html` body of the base layout is still rendered as is.

---
'@wbce-d9/api': patch
---

Added `AUTH_<PROVIDER>_DEFAULT_REDIRECT_URL` (OpenID): URL to redirect to when `/auth/login/<provider>/callback` is
reached without the login cookie set by `/auth/login/<provider>`. Without it, d9 keeps redirecting to `/admin/login`.

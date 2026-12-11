---
'@wbce-d9/api': patch
---

Added `AUTH_<PROVIDER>_DEFAULT_REDIRECT_URL` (OpenID and OAuth2): URL to redirect to when
`/auth/login/<provider>/callback` can't retrieve the login redirect set by `/auth/login/<provider>`. Without it, d9
redirects to `/admin/login`, as OpenID already did (OAuth2 used to return a 401 error).

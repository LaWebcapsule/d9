---
'@wbce-d9/api': patch
---

On Oracle, the `year()` function now returns the calendar year. It returned the ISO week-numbering year, which can
differ from the calendar year between December 29 and January 3 (2026 instead of 2025 for `2025-12-29`).

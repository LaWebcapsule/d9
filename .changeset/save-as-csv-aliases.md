---
'@wbce-d9/app': patch
---

Fixed "Download Page as CSV", which did nothing since the alias fields rework: relational values are now read from their
alias in the table layout, and from their field key in the cards, calendar and map layouts

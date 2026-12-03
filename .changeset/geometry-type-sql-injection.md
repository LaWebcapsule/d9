---
'@wbce-d9/api': patch
---

Fixed an SQL injection through the geometry field type (GHSA-chfm-g7r3-vv42): `POST /collections` didn't check the types
of the fields it creates, and any type starting with `geometry` had its subtype written into the `CREATE TABLE`
statement as is. Only the known geometry types (`geometry`, `geometry.Point`, `geometry.LineString`, `geometry.Polygon`,
`geometry.MultiPoint`, `geometry.MultiLineString`, `geometry.MultiPolygon`) are now accepted when a column is created.

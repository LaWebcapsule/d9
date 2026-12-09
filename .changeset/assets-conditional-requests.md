---
'@wbce-d9/api': minor
---

`GET` and `HEAD /assets/:id` now answer conditional requests: responses carry a weak `ETag` and `If-None-Match` /
`If-Modified-Since` get a `304 Not Modified` without streaming the file. The `Last-Modified` header is now also sent on
SQLite, where it was silently missing, and is no longer sent for presets (`?key=`), which can change under the same key.

System presets are no longer altered by the requests that use them: `format: 'auto'` is negotiated on every request
instead of keeping the format of the first one, and a new variant is no longer generated on every request.

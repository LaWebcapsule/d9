---
'@wbce-d9/api': minor
---

`GET` and `HEAD /assets/:id` now answer conditional requests: responses carry a weak `ETag` and a matching
`If-None-Match` gets a `304 Not Modified` without streaming the file. `If-Modified-Since` alone still returns the file.
The `Last-Modified` header is now also sent on SQLite, where it was silently missing, and is no longer sent for presets
(`?key=`), which can change under the same key.

System presets are no longer altered by the requests that use them: `format: 'auto'` is negotiated on every request
instead of keeping the format of the first one, and a new variant is no longer generated on every request.

Following [RFC 9110 §14.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-14.2), `Range` is now evaluated after
the preconditions, so a matching `If-None-Match` gets a `304` whatever the range, and `HEAD` ignores it. A transformation requested with a `Range` is no longer generated from a truncated source.

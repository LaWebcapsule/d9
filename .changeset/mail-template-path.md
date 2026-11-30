---
'@wbce-d9/api': patch
---

Mail templates are now looked up by the Liquid engine in its template folders only (`EXTENSIONS_PATH/templates`, then
the system templates), so a template name such as `../x` or an absolute path no longer renders a file outside them
(GHSA-mf59-3w52-vvfv). A custom template that is a symbolic link to a file outside these folders is no longer rendered:
copy the file, or link the whole `templates` folder instead. In a template, an `include`, `render` or `layout` name
starting with `./` or `../` is now looked up next to that template first, then in the template folders (still within
them).

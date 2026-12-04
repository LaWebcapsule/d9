---
'@wbce-d9/api': patch
'@wbce-d9/app': patch
---

Fixed stored cross-site scripting through the project color (GHSA-788p-cvgf-q973): the app wrote `project_color`
unescaped into the markup of its generated favicon. The favicon now only uses a hex color, from the project color or
else from `--primary`, and falls back to the default purple otherwise. The login page applies the same rule before
deriving its colors, so an invalid color no longer breaks it. The `project_color` system field also gets a validation
rule, so saving the settings with a `project_color` that isn't a hex color (`#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa`)
is refused.

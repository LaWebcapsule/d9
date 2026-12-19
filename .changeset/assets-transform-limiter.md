---
'@wbce-d9/api': patch
---

`ASSETS_TRANSFORM_MAX_CONCURRENT` now counts a transformation as soon as it is admitted. A burst of requests could all
get through before the first one reached sharp, which only counts a task once its source has been read

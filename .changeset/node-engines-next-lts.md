---
'@wbce-d9/api': patch
'@wbce-d9/extensions-sdk': patch
---

`engines.node` accepts Node.js 24 again (`^22 || ^24`), so you can check your project on Node.js 24 before d9 requires
it without `engine-strict` blocking the install. isolated-vm is updated to 6.2.0.

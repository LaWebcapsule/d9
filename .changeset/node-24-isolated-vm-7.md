---
'@wbce-d9/api': major
'@wbce-d9/extensions-sdk': major
'@wbce-d9/directus9': major
---

d9 now requires Node.js 24: `engines.node` is `^24 || ^26`, and the Docker image ships Node.js 24. Node.js 22 is no
longer supported: `isolated-vm`, behind the "Run Script" operation of Flows, is updated to 7, which doesn't support
Node.js 22, and the API doesn't start on it. Node.js 26 is accepted so you can check your project on it ahead of the
next switch, scheduled for 2028-01-31; the startup warning about it starts on 2027-12-01.

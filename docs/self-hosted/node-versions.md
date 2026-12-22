---
description: Which Node.js versions d9 supports, and how and when d9 moves to the next one.
readTime: 2 min read
---

# Supported Node.js Versions

> d9 supports a single Node.js LTS version at a time.

d9 is maintained by a small team. Supporting a single Node.js version lets us test every release on the exact version it
runs on, instead of spreading our CI and support across several.

## Policy

- d9 moves to the next Node.js LTS version in a major release, before the current version reaches its end of life and at
  the latest one quarter before it.
- The switch is announced at least two months ahead: in the release notes, in a pinned GitHub issue, and by a warning in
  the API logs at startup.

The Docker image always ships the supported Node.js version. Docker users only need to check that their extensions run
on it.

## Versions

| d9 version | Node.js | Node.js end of life | Switch to the next version |
| ---------- | ------- | ------------------- | -------------------------- |
| 12.x       | 22      | 2027-04-30          | 2027-01-31 (Node.js 24)    |
| 13.x       | 24      | 2028-04-30          | 2028-01-31 (Node.js 26)    |

See the [Node.js release schedule](https://github.com/nodejs/Release#release-schedule) for the end of life dates.

## Accepted Node.js Versions

The `engines.node` field of d9's packages accepts the supported version and the next one (`^24 || ^26` for 13.x), so you
can check your extensions and runtime environment on the next version before the switch, as the startup warning asks.
Installing on any other version fails when `engine-strict` is enabled, and prints a warning otherwise.

The range is bound by [`isolated-vm`](https://github.com/laverdet/isolated-vm), the native module behind the "Run
Script" operation of Flows: `isolated-vm` 7, used since d9 13.x, supports Node.js 24 and 26 but not Node.js 22, so d9
13.x doesn't start on Node.js 22.

## Startup Warning

Ahead of a switch, the API logs a warning at startup when it runs on a Node.js version that the next major release of d9
won't support: 12.x warns on Node.js 22, and 13.x warns on Node.js 24 from 2027-12-01, two months before the switch.

# Contributing

Heya! Welcome to d9, and thank you for taking the time to contribute back to Open Source Software! We want
everybody to be able to contribute to d9, no matter your background or expertise. In order to facilitate that,
we've put together a couple tips and tricks below. Our team truly appreciates every single contributor, community
member, GitHub star, pull-request, bug report, and feature request. Keeping d9 completely free and open-source is
our way of saying: **Thank you!**

> We're here to help!
>
> If you have _any_ questions along your contributor journey, please feel free to reach out on
> [GitHub Discussions](https://github.com/LaWebcapsule/d9/discussions) or in
> [an issue](https://github.com/LaWebcapsule/d9/issues/new/choose).

## Code of Conduct

**The d9 [Code of Conduct](https://github.com/LaWebcapsule/d9/blob/main/code_of_conduct.md) is one of the
ways we put our values into practice. We expect all of our staff, contractors and contributors to know and follow this
code.**

**Our contributors and maintainers work extremely hard to build d9 as open-source software. Please be
respectful of those efforts throughout our ecosystem. Trolling, harassing, insulting, or other unacceptable behavior by
participants will not be tolerated.**

In the interest of fostering an open and welcoming environment, we as contributors and maintainers pledge to making
participation in our project and community a harassment-free experience for everyone, regardless of age, body size,
disability, ethnicity, sex characteristics, gender identity and expression, level of experience, education,
socio-economic status, nationality, personal appearance, race, religion, or sexual identity and orientation.

Examples of behavior that contributes to creating a positive environment include:

- Using welcoming and inclusive language
- Being respectful of differing viewpoints and experiences
- Gracefully accepting constructive criticism
- Focusing on what is best for the community
- Showing empathy towards other community members

**Before continuing, please take a moment to read our full
[Code of Conduct](https://github.com/LaWebcapsule/d9/blob/main/code_of_conduct.md).**

## Ways to Contribute

### Reporting Bugs

If you happen to run into a bug, please post an Issue on our main GitHub Issue board:
https://github.com/LaWebcapsule/d9/issues

Please be as explicit and detailed as you can in the bug report. The more information available, the easier it is for
other contributors to help you find the solution or fix. Consider adding a schema snapshot file, or a database dump.

### Leaving Feedback

If you have a great idea for an improvement of the platform, or any other feedback, please make sure to open a new
Discussion on our GitHub Discussions board: https://github.com/LaWebcapsule/d9/discussions

### Document the Project

The [d9 Docs](./docs/) are living documents that can always be improved on. Notice any
parts of the docs in dire need of some tender love and care? Feel free to open a Pull Request!

### Helping Others

The d9 community is launching, and we welcome questions and contributions. Helping
out your fellow developers by answering questions on
[GitHub Discussions](https://github.com/LaWebcapsule/d9/discussions/categories/q-a) is a great way to help the
project.

### Pull Requests

Issues marked "Community" are ready to be implemented by anybody at any point! If you're looking to implement an issue
that doesn't have that label, please make sure to ping the maintainers before getting started!

#### Developer Certificate of Origin

There is no license agreement: contributions are under the GPLv3 license. Every commit must be signed off
(`git commit -s`) to certify the [Developer Certificate of Origin](https://developercertificate.org/), which states that
you wrote the change or have the right to submit it under the project's license.

#### AI-Assisted Contributions

More and more contributions are generated with AI. They are usually relevant, and they are welcome! However, they also
tend to share the same flaws: they overlook some of the repository's structures, such as cache handling, permissions or
rate limiters. They also take longer to review than fully human-written contributions. To keep reviewing them
sustainable, this repository relies on two mechanisms:

1. **AI first-pass review.** Every Pull Request first gets a review from an AI tool. This review is advisory only:
   contributors are free to dismiss its comments. We are currently testing [CodeRabbit](https://www.coderabbit.ai/)
   for this.
2. **Direct edits by maintainers.** When an AI-generated contribution runs into the usual AI pitfalls and maintainers
   expect that several review rounds would be needed, they may directly change the content of the Pull Request, and
   will explain what they changed and why. The more a contributor takes part in the project, the less likely this is to
   happen. Contributors remain credited as authors. Please keep
   [Allow edits from maintainers](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/allowing-changes-to-a-pull-request-branch-created-from-a-fork)
   enabled on your Pull Request.

Neither mechanism replaces human review: every Pull Request still needs a maintainer's approval and a passing CI before
being merged.

#### Bug Fixes

We treat Issues on the main repo as actionable items we want to get done. This also means that we welcome PRs for any
Issue that has been labeled either "Bug", "Improvement", or "New Feature". Labeled issues are bugs or new features that
have been triaged, accepted, and are ready to be implemented.

#### Security Fixes

A vulnerability that is not public yet must be fixed in the private fork of its
[security advisory](https://github.com/LaWebcapsule/d9/security/advisories), not in a public Pull Request. See
[Reporting Security Vulnerabilities](#reporting-security-vulnerabilities).

#### Implementing Features

With the continuous growth of d9, more and more people are relying on d9 for (critical) data workloads in
various use cases. This means we need to be careful with any changes that might affect the stability,
performance, or scalability of d9. For this reason, it's important that any new feature is properly thought
through and discussed before being implemented.

Before you start writing code to implement your new feature idea, please read through and understand our triaging
process for new features before diving in. While we encourage and appreciate every code contribution, please understand
that we can't merge every suggested code change.

##### Triaging Process

Feature Request Discussions that are deemed ready to be implemented with the discussed implementation details are marked
"Accepted" and converted into an Issue, at which point the feature is ready to be implemented.

New feature ideas reported directly to issues might be converted into a Discussion for further triaging at
the core team's discretion first. This is often due to a lack of detail, or lack of proven interest.

Each Pull Request that comes in is required to resolve [an open Issue](https://github.com/LaWebcapsule/d9/issues)
that is labeled "Bug", "Improvement", or "New Feature". This ensures that any code change made implements a known
actionable item, be it a feature or otherwise.

### Reporting Security Vulnerabilities

If you believe you have discovered a security issue within a d9 product or service, please open a
[private security vulnerability report](https://github.com/LaWebcapsule/d9/security/advisories/new). Do not open a
public issue for security problems.

See our [Security Policy](./security.md) for what to expect after reporting, the disclosure timeline, and how
researchers are credited.

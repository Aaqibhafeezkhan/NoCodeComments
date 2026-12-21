# Contributing to NoCodeComments

Thanks for considering a contribution.

## Find and claim work

Start with currently open, unassigned tasks:

- [Good first issues](https://github.com/Aaqibhafeezkhan/NoCodeComments/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee+label%3A%22good+first+issue%22) are small, clearly scoped starting points.
- [Up-for-grabs issues](https://github.com/Aaqibhafeezkhan/NoCodeComments/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee+label%3Aup-for-grabs) are open for contributors; read each issue for expected complexity.
- [Help-wanted issues](https://github.com/Aaqibhafeezkhan/NoCodeComments/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee+label%3A%22help+wanted%22) are areas where maintainers are explicitly inviting help.

Before you begin, comment on the issue with a short note about the approach you plan to take. Check that it is not assigned and that no active pull request already covers it. For parser or CLI behavior changes, wait for maintainer feedback on scope before investing heavily. If the issue is no longer available, choose another rather than duplicating work.

Keep one issue per pull request. Link the issue in the pull request description (for example, `Closes #123`) so the work and discussion stay connected.

## Before you start

- Check the [project roadmap](https://github.com/Aaqibhafeezkhan/NoCodeComments/issues/17) for larger parser, CLI, safety, and release work.
- For substantial changes, open or comment on an issue first so the scope is agreed before implementation.
- Keep pull requests focused and avoid unrelated formatting or dependency changes.

## Local setup

No dependency installation or build step is required for the browser application. Serve the repository root with a static server:

```bash
python -m http.server 8000
```

Use Node.js 20 or newer for the test suite:

```bash
npm test
```

## Code and tests

- Follow the existing vanilla JavaScript and ES module style.
- Keep browser functionality dependency-free unless a change clearly justifies a dependency.
- Add regression tests for comment syntax, string/regex protection and malformed input whenever parser behavior changes.
- Do not describe a language profile as fully supported unless its behavior is covered by representative tests.
- Keep the scanner conservative. Do not silently remove code that may not be a comment.
- Do not add telemetry, remote code processing or source-code uploads.

## Pull requests

A useful pull request includes:

1. The problem and intended behavior.
2. A concise description of the implementation.
3. Tests added or updated.
4. Any language limitations or compatibility implications.

Keep changes focused and avoid unrelated formatting or dependency changes.

## Reporting issues

Use the bug report template for reproducible defects and the feature request template for proposed behavior. Include a minimal input example and expected output when reporting parser behavior.

# NoCodeComments

[![Deploy](https://github.com/Aaqibhafeezkhan/NoCodeComments/actions/workflows/deploy.yml/badge.svg)](https://github.com/Aaqibhafeezkhan/NoCodeComments/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**Strip source-code comments without damaging the code around them.**

NoCodeComments is a browser-first, privacy-friendly code comment remover. Paste code or open a local file, choose a language or use auto-detection, and get a comment-free result you can copy or download. Processing happens in your browser; source code is not uploaded to a server.

## Features

- Conservative lexical scanning for line and block comments.
- Protects comment-like text inside configured strings, template literals and regex literals.
- Preserves line breaks inside removed multiline comments.
- Explicit language profiles for dozens of language families, plus a conservative generic fallback.
- Language detection from common filenames and source-code patterns.
- Drag-and-drop and local file opening.
- Copy, swap, clear and download actions.
- Optional blank-line collapsing and long-line wrapping.
- Live character, line and byte statistics.
- Light and dark themes.
- Keyboard shortcuts: `Ctrl+Enter` process, `Ctrl+Shift+S` swap, `Ctrl+D` download, `Ctrl+L` clear.
- No account, backend, build step or external service required.

## Try it

Open the [NoCodeComments web app](https://aaqibhafeezkhan.github.io/NoCodeComments/).

To run locally, clone the repository and serve the project directory with any static HTTP server:

```bash
git clone https://github.com/Aaqibhafeezkhan/NoCodeComments.git
cd NoCodeComments
python -m http.server 8000
```

Then open http://localhost:8000.

## Development and tests

Requires Node.js 20 or newer.

```bash
npm test
```

The test suite uses Node's built-in test runner. There is no dependency installation or application build step.

## Standalone CLI

Node.js 20 or newer is required for the CLI. It uses the existing lexical scanner and does not add dependencies.

```bash
node bin/nocodecomments.js --help
node bin/nocodecomments.js --version
node bin/nocodecomments.js --list-languages
node bin/nocodecomments.js --language javascript input.js --output output.js
cat input.js | node bin/nocodecomments.js --language javascript
node bin/nocodecomments.js --dir ./src --output-dir ./stripped --include '**/*.js' --exclude '**/*.generated.js'
node bin/nocodecomments.js --dry-run --dir ./src --output-dir ./stripped
node bin/nocodecomments.js --check --dir ./src
node bin/nocodecomments.js --report --dir ./src
node bin/nocodecomments.js --report --dir . --respect-gitignore
node bin/nocodecomments.js --check --json --dir ./src
node bin/nocodecomments.js --in-place input.js
```

Run `--list-languages` alone to see the IDs accepted by `--language`. Each row shows the ID, display name and file extensions, sorted by ID. A dash means the profile has no registered extensions.

A single file is written to a separate `.stripped` output by default; the original remains untouched. Directory mode preserves relative paths and never writes into the source directory. In-place mode is explicit, creates a sibling `.bak` backup, and refuses to replace a file if that backup already exists. File permissions and timestamps are retained where the platform supports them.

Repeat `--include` and `--exclude` options to filter project scans. Excludes win over includes. Patterns support `*`, `?`, and `**`. Nested `.nocodecommentsignore` files may exclude paths and use `!` to re-include later entries within that ignore file. Symlinks are skipped and files containing NUL bytes are rejected as binary.

Add `--respect-gitignore` to a directory scan to read `.gitignore` files from the scan root down. The CLI needs no Git installation. It skips these rules by default and never looks above `--dir` for them.

For example, `build/` excludes that directory at any depth, while `/build/` applies only beside the ignore file. To keep one generated file, use `build/*` followed by `!build/keep.js`. With `build/`, Git excludes the parent directory, so a rule for the child cannot bring it back. The last matching rule wins, with nested files taking precedence over parent files.

The CLI checks `--include` and `--exclude` first. An include cannot override an ignore rule. A `!` rule in `.gitignore` cannot override `--exclude` or your `.nocodecommentsignore` file. Use `--report` to see which rule file excluded each path.

For stdin, use `nocodecomments --filename config.toml` to infer a profile without opening the named file. Do not combine this hint with a file argument or `--dir`.

An explicit `--language` or configured language takes precedence over the filename. For stdin and single files without a recognized filename, the CLI checks for a shebang such as `#!/usr/bin/env -S python3 -u` before falling back to the generic profile. It reads the interpreter name without running it. Directory scans still select files by name.

By default every comment is stripped, including licence notices. Pass `--preserve-license` (or set `"preserveLicense": true` in config) to keep clearly defined licence-comment forms whole: SPDX tags (`SPDX-License-Identifier:`, `SPDX-FileCopyrightText:`, `SPDX-FileContributor:`), copyright notices (`Copyright (c) 2026 ...`, `© 2026 ...`), `Licensed under ... License` lines, `@license`/`@preserve`/`@copyright` tags, and bang comments such as `/*! ... */`. A passing mention of the word "license" or "copyright" is still stripped.

Pass `--preserve-toolchain-directives` (or set `"preserveToolchainDirectives": true` in `.nocodecomments.json`) to preserve an opt-in allowlist of JavaScript/TypeScript build and coverage comments: `#__PURE__`, `#__NO_SIDE_EFFECTS__`, `@vite-ignore`, `@vite-env-only`, webpack magic comments (`webpackChunkName`, `webpackMode`, `webpackPrefetch`, `webpackPreload`, `webpackFetchPriority`, `webpackInclude`, `webpackExclude`, `webpackExports`, `webpackIgnore`, `webpackFallback`), and Istanbul/c8/v8 ignore directives. Unknown directives remain ordinary comments and are stripped. The scanner keeps these directives inside template expressions and JSX comment containers, too. Quoted strings and the literal parts of templates stay untouched. This option does not change default output.

An optional versioned `.nocodecomments.json` config supports `language`, `include`, `exclude`, `ignoreFile`, `preserveLicense`, and `preserveToolchainDirectives`. Explicit command-line values override config defaults. The CLI writes transformed source to stdout only in stdin mode; diagnostics are sent to stderr.

Use `--check` in CI to compare a file, a directory or stdin with the stripped result. It reports each input that would change on stderr and writes no files or transformed source. Directory checks use the same filters and don't require `--output-dir`. Use `--check` separately from `--dry-run` and `--in-place`.

Use `--report` with `--dir` to see which files a scan would process, before you run it. It takes the same filters, reads no source file and writes nothing. Each line on stdout has three tab-separated fields: `selected`, the path and the language profile, or `excluded`, the path and the reason:

```text
selected	src/app.js	javascript
excluded	src/app.generated.js	matches --exclude **/*.generated.js
excluded	src/logo.png	unsupported file type
excluded	src/vendor/lib.js	ignored by src/.nocodecommentsignore
```

The reasons are given in the order in which the filters apply: `--include`, `--exclude`, ignore files, dotenv files, unsupported types. Symbolic links are listed but not followed.

Exit codes: `0` success (clean in check mode), `1` at least one input would change under `--check`, `2` invalid arguments or config, `3` file or directory I/O failure, and `4` transformation failure. Errors take precedence over changes.

Add `--json` for a summary a CI job can read. It works in every processing mode and changes neither the exit code nor the files written.

```json
{
  "version": 1,
  "checkedFiles": ["a.js", "b.js"],
  "changedFiles": ["b.js"],
  "skippedFiles": ["notes.txt"],
  "errors": [{ "file": "bad.js", "type": "io", "message": "Refusing binary file: ..." }],
  "exitCode": 3
}
```

`checkedFiles` lists the files read without an error, and `changedFiles` those of them whose comments were stripped or would be. `skippedFiles` lists the files a directory scan passed over: filtered out, ignored or of an unsupported type. Paths are relative to `--dir`; a single file is named as you typed it, and stdin is `stdin` or the `--filename` value. An error's `type` is `arguments`, `io` or `processing`, matching exit codes `2`, `3` and `4`, and its `file` is `null` for invalid arguments or config. When the scan of `--dir` itself fails, `file` is the directory you typed and the lists hold the files reached before that.

The summary goes to stdout and the usual messages stay on stderr. When stdout carries the source stripped from stdin, the summary goes to stderr in place of those messages. If the options cannot be read, no source is written and the summary goes to stdout.

## How it works

The reusable transformation function is `stripComments(code, language, options)` (with `{ preserveLicense: true }` or `{ preserveToolchainDirectives: true }` for the corresponding opt-ins) in [src/comment-stripper.js](src/comment-stripper.js). Language-specific delimiters and protected-string behavior live in [src/languages.js](src/languages.js).

The `dotenv` profile recognizes `.env` and names such as `.env.production`. It removes full-line comments and trailing comments after quoted values or whitespace. In bare values, it keeps attached hashes such as `URL=https://example.test/#intro`. It never expands variables. To avoid copying secrets, directory scans skip automatically detected dotenv files. To process them explicitly, use `--language dotenv --include '**/.env*'` with your directory options.

The `systemd` profile detects `.service`, `.timer`, `.socket`, `.target`, `.mount` and `.path` unit files. It removes full-line `#` and `;` comments (preserving leading indentation and line endings) while keeping inline markers, quoted values and backslash-continued lines intact.

The `go` profile keeps lines that instruct the Go tools: `//go:` directives such as `//go:build` and `//go:embed`, and `// +build` lines where Go reads them. It removes every other comment, including `//line`, `//export` and the C code above `import "C"`.

The `nginx` profile removes `#` comments while preserving `#` inside single- and double-quoted directive values. It matches `nginx.conf` automatically and is selectable explicitly with `--language nginx`, without treating arbitrary `.conf` files as Nginx configs.

The `javascript`, `typescript` and `css` profiles keep valid `sourceMappingURL` comments so generated files retain their source-map references.

The scanner is lexical, not a full parser or AST transformer. It does not compile, execute or guarantee syntactic validity of transformed code. Language dialects and context-sensitive grammar can require more sophisticated parsing. See [Java and C# string handling](docs/java-csharp-string-handling.md) for the supported literal forms and interpolation limitations. Unknown languages use a best-effort generic profile; select the language explicitly when accuracy matters.

See [Phase 0 parser baseline](docs/phase-0-parser-cli-baseline.md) for the supported behavior and limitations. The original implementation remains available in [legacy/](legacy/).

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md), follow the issue templates, and include focused regression tests for parser changes. Start with an open, unassigned task: [good first issues](https://github.com/Aaqibhafeezkhan/NoCodeComments/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee+label%3A%22good+first+issue%22) · [up for grabs](https://github.com/Aaqibhafeezkhan/NoCodeComments/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee+label%3Aup-for-grabs) · [help wanted](https://github.com/Aaqibhafeezkhan/NoCodeComments/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee+label%3A%22help+wanted%22).

Before starting, comment on the issue with your intended approach so maintainers and other contributors can avoid duplicate work. The [project roadmap](https://github.com/Aaqibhafeezkhan/NoCodeComments/issues/17) tracks the ongoing parser, CLI, safety, and release phases.

## Security

Please do not publish security vulnerabilities in public issues. See [SECURITY.md](SECURITY.md) for private reporting guidance.

## Deployment

The GitHub Pages workflow in `.github/workflows/deploy.yml` is manual-only. To publish the current `main` branch, open **Actions → Deploy → Run workflow** and start it. The workflow uploads the repository's static site files and deploys them to GitHub Pages. Pushes, pull requests, schedules, and releases do not start a deployment. After the run succeeds, verify the published site at the configured GitHub Pages URL.

## License

NoCodeComments is licensed under the [MIT License](LICENSE). This applies to original project code and documentation owned by this project; third-party material remains subject to its own terms.

# Language support and limitations

NoCodeComments uses conservative lexical scanning. It is not a compiler, AST transformer, or full language parser. A profile describes comment delimiters and protected literal forms; it does not promise complete grammar support.

## Profiles

| Profile | Line comments | Block comments | Protected literals |
| --- | --- | --- | --- |
| JavaScript / TypeScript | \`//\` | \`/* ... */\` | quoted strings, templates and heuristic regex literals |
| C++ | `//` | `/* ... */` | single/double quotes and raw strings such as `R"tag(...)tag"` |
| Protocol Buffers (`.proto`, `protobuf`) | `//` | `/* ... */` | single- and double-quoted strings |
| Rust | `//` | `/* ... */` | characters, quoted strings, raw strings (`r#"..."#`) and raw byte strings (`br##"..."##`) |
| Java, C, C#, Go, Swift, Kotlin, Scala, Dart, Groovy, D, Solidity | \`//\` | \`/* ... */\` | single/double quotes |
| Python, Ruby, Perl, R, Shell, PowerShell, YAML, Dockerfile, Elixir | \`#\` or language-specific | profile-dependent | single/double quotes; Python triple strings; YAML literal (`\|`) and folded (`>`) block scalars |
| Starlark (`.bzl`, `.star`) | `#` | none | single, double, and triple-quoted strings, including raw strings |
| Makefile | `#` | none | escaped `\\#`, recipes, `define` bodies, and `$(...)` or `${...}` |
| CSS, HTML, XML, JSONC | profile-dependent | CSS/JSONC block comments; HTML/XML markup comments | quoted strings |
| SCSS, Less | `//` | `/* ... */` | quoted strings, unquoted `url(...)` values, `//` after a URL scheme such as `https:`, custom property values, and Less inline JavaScript in backticks |
| HCL (Terraform, OpenTofu) | `#`, `//` | `/* ... */` | quoted strings and heredocs, with their `${...}` and `%{...}` |
| SQL | `--` | `/* ... */` | single/double quotes and PostgreSQL dollar quotes |
| PL/SQL | `--` | `/* ... */` | single/double quotes |
| TOML | `#` | none | basic and literal strings, including both multiline forms |
| Common Lisp | `;` | nested `#\| ... \|#` | strings, characters such as `#\;`, and symbols such as `\|a;b\|` |
| Lua, Haskell, Julia, Nim, MATLAB, Fortran, Lisp, Erlang, Prolog, Pascal, Visual Basic, Batch, Assembly | profile-specific | profile-specific | configured quoted strings |
| COBOL | ``*>`` inline; fixed-format comment records (`*` or ``/`` in column 7) through the opt-in `cobol-fixed` profile | none | quoted strings |

The canonical profile list lives in \`src/languages.js\`. Tests identify a representative fixture for each registered profile. The generic profile is best-effort only.

## Makefile comments

`Makefile`, `GNUmakefile` and `.mk` files select the Makefile profile. A comment that ends in a backslash continues on the next line, and all of it is removed. Quotes do not protect a `#`, because make does not treat them specially. These parts stay untouched:

- Recipe lines (starting with a tab or the `.RECIPEPREFIX` character), their continuation lines, and recipes after `target: prerequisites ;`, since make passes their `#` text to the shell.
- The body of `define ... endef`.
- A `#` inside `$(...)` or `${...}`; GNU make before 4.3 starts a comment there.
- A line with a comment directly after an even number of backslashes, such as `path\\# note`.

## Shebang lines

In profiles with `#` comments, such as Shell, Python, Ruby and Makefile, a first line such as `#!/usr/bin/env bash` stays unchanged, also after a byte order mark. The path has to be absolute. The same text on any other line is an ordinary comment and is removed.

## Objective-C and MATLAB

A shared .m file defaults to MATLAB unless a line starts with an Objective-C declaration
(@interface, @implementation, @protocol) or an import directive with a quoted or angled path.
The .mm extension selects the Objective-C profile. For ambiguous snippets, choose the profile
in the editor or use --language objectivec or --language matlab on the command line.
Filename-only reports cannot inspect source and keep the MATLAB default.

## Python directives

The Python profile keeps these comments, with their codes, because tools act on them:

- `# type: ignore` and `# type: ignore[code]`
- `# noqa`, `# noqa: E501, W291`, and the file-level `# ruff: noqa` and `# flake8: noqa`
- `# pragma: no cover` and `# pragma: no branch`
- `# fmt: off`, `# fmt: on` and `# fmt: skip`, when nothing else follows them

They count at the start of a comment and after another `#` in it. Other text in the comment is removed, so `# noqa: E501 long URL` becomes `# noqa: E501`. All other comments are removed, including those for other tools.

## Common Lisp comments

Files ending in `.lisp`, `.lsp` or `.cl` select the Common Lisp profile. `#|` opens a comment only at the start of a token, because in `a#|b|` it is part of the symbol. An unclosed block comment leaves the remaining input untouched. Forms disabled with `#+(or)` or `#-(and)` are code, and stay. The Lisp/Scheme profile, used for `.clj`, `.cljs` and `.scm`, only removes `;` comments.

## Haskell pragmas

The Haskell profile keeps compiler pragmas such as `{-# LANGUAGE OverloadedStrings #-}`, `{-# OPTIONS_GHC -Wall #-}` and `{-# INLINE f #-}` unchanged. It knows the pragmas in the [GHC user's guide](https://downloads.haskell.org/ghc/latest/docs/users_guide/exts/pragmas.html), in any letter case. A block with another name, or one that does not end in `#-}`, is an ordinary comment and is removed.

## COBOL fixed-format comments

Files ending in `.cob` or `.cbl` select the COBOL profile, which removes inline `*>` comments only. Fixed-format handling is opt-in: pass `--language cobol-fixed` (or `stripComments(code, 'cobol-fixed')`) for fixed-format source with a six-column sequence area and indicator column 7. A `*` or `/` in column 7 marks the whole line as a comment record (`/` also denotes a page eject) and the record is removed; sequence and indicator columns of non-comment records, blank lines, and inline `*>` comments inside code areas are preserved. Lines whose indicator column holds anything else are preserved unchanged rather than guessed at, and free-format COBOL is never affected.

## TOML strings

Files ending in `.toml` select the TOML profile. The scanner preserves `#` in quoted keys and values. Backslashes escape quotes only in [basic strings](https://toml.io/en/v1.1.0#string). An unclosed string or ambiguous multiline closing delimiter leaves the remaining input untouched.

## Swift tools version

The Swift profile keeps a `// swift-tools-version: x.y` line unchanged when nothing but blank lines comes before it, because Swift Package Manager reads it there. The same text anywhere else is an ordinary comment and is removed.

## SQL strings

The SQL profile preserves [PostgreSQL dollar-quoted strings](https://www.postgresql.org/docs/current/sql-syntax-lexical.html#SQL-SYNTAX-DOLLAR-QUOTING) such as `$$...$$` and `$tag$...$tag$`. Tags are case-sensitive. Without a matching closing delimiter the scanner preserves the rest of the input, including comment markers.

In a MySQL script, a standalone `DELIMITER $$` line suspends dollar quoting until another standalone `DELIMITER` command selects a different terminator. This lets the scanner remove comments inside stored procedures.

Files ending in `.pls`, `.pkb` or `.pks` select the PL/SQL profile, where `$$PLSQL_LINE` and similar directives leave the rest of the file open to comment removal. For Oracle scripts saved as `.sql`, select PL/SQL or pass `--language plsql`.

## Shell here-documents

The Shell profile preserves the body of `<<EOF`, `<<'EOF'` and `<<"EOF"` through a line matching the delimiter exactly. With `<<-`, the scanner ignores leading tabs when matching the delimiter and keeps the original indentation in the output. It leaves substitutions inside the body untouched. If the closing line is missing, it preserves the remaining input.

## Terraform and OpenTofu

Files ending in `.tf`, `.tfvars`, `.tofu` or `.hcl` select the HCL profile. `--language` also accepts `terraform` and `opentofu`. The scanner keeps quoted strings and heredocs unchanged, so a script in a heredoc keeps its shebang and its own comments. It follows strings, braces and further heredocs inside `${...}` and `%{...}`, and leaves comments in there in place. As in Terraform, spaces around the closing word of a heredoc do not matter, with `<<EOT` and with `<<-EOT`. If a string, an interpolation or a heredoc is not closed, the scanner preserves the remaining input.

## Python strings

Raw, byte, Unicode and formatted string prefixes are scanned by preserving the prefix characters and then consuming the quoted literal. In f-strings and t-strings, the scanner also follows the `{...}` fields, which since Python 3.12 can contain any string, including one with the same quotes such as `f"{d["#"]}"`. A field is copied unchanged, so comments inside it are kept. If an f-string or a field is not closed, the scanner preserves the remaining input.

## PowerShell

The scanner preserves [single- and double-quoted here-strings](https://learn.microsoft.com/en-us/powershell/scripting/lang-spec/chapter-02#2352-string-literals), including comment markers and line endings. Only whitespace may follow `@'` or `@"` on the opening line. The matching `'@` or `"@` must start in the first column. If it is missing, the remaining input is preserved. The scanner treats the body as literal text, including interpolation expressions.

## JavaScript and TypeScript

The scanner preserves template text, including escaped backticks and escaped `\${` sequences. Inside `${...}`, it strips comments while tracking nested braces, strings, regex literals and nested templates. If the template or an interpolation is left open, the scanner keeps the original text from the opening backtick through the end of the input.

Regex-literal detection is heuristic. Ambiguous slash expressions, newer syntax, decorators, JSX edge cases and TypeScript-specific grammar may require explicit review. Use representative tests before relying on transformations in production.

## File processing safety

The CLI writes to a separate output by default. Directory mode preserves relative paths and never writes into the source tree. Symlinks are not traversed; files containing NUL bytes are treated as binary and skipped with an error. In-place mode is explicit and creates a sibling \`.bak\` copy; an existing backup prevents replacement.

Run \`npm test\` for regression tests. Run \`npm run benchmark\` for repeatable local scanner measurements. Benchmark numbers are environment-specific and are not release performance claims.


## Large browser inputs

The browser worker uses an initial 1,000,000-character cutoff, matching the large-input size included in the repeatable benchmark workload. A newer edit replaces the request: one that still waits is cancelled and the worker stays, and a scan that already runs is ended with its worker. Answers to older requests are ignored. Smaller inputs stay on the synchronous path. Worker failures fall back to the synchronous implementation, and the input remains in the editor. Re-run the benchmark on representative devices before changing the cutoff.

Messages to `src/comment-worker.js`:

| Message | Answer |
| --- | --- |
| `{ type: 'strip', id, source, language }` | `{ type: 'started', id }`, then `{ id, source, language, result }` or `{ id, source, language, error }` |
| `{ type: 'cancel', id }` | `{ type: 'cancelled', id }` if the request still waits, otherwise nothing |
| `{ id, source, language }` | as `strip`, without the `started` message |

Any other message gets `{ id, error }`.

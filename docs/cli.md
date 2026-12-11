# CLI reference

Use `node bin/nocodecomments.js --help`. With no path, input is read from stdin and transformed output goes to stdout. A single file defaults to a sibling name ending in `.stripped` while retaining the extension; `--output` selects another destination. Directory mode requires `--output-dir` and preserves relative paths.

Repeat `--include` and `--exclude` rules; excludes win. Globs support `*`, `**`, and `?`. Nested `.nocodecommentsignore` files apply under their containing directory; rules are evaluated in order and `!` re-includes a path. Symbolic links are skipped.

Optional `.nocodecomments.json` (or `--config`) is version 1 and accepts `language`, `include`, `exclude`, `ignoreFile`, and `outputDir`. CLI settings take precedence.

Normal mode never overwrites the source. `--dry-run` never writes. `--in-place` explicitly opts into replacement, creates a non-overwriting backup, uses a temporary file, preserves permissions and timestamps where supported, and retains source line endings.

Exit codes: 0 success; 2 invalid arguments/config; 3 input error; 4 write/partial failure; 5 transformation failure.

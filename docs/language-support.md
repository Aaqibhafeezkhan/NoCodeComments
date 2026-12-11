# Language support and parser limitations

NoCodeComments uses conservative lexical scanning, not a compiler or full parser. The test suite now exercises a representative comment delimiter and string-protection rule for every registered profile; this does not claim complete grammar support.

| Profile groups | Delimiters | Known boundaries |
|---|---|---|
| JavaScript/TypeScript | // and /* */ | Regex literals are heuristic; template interpolation is not parsed as a full grammar. |
| Python | # | Single, double and triple-quoted literals, including raw/bytes/unicode/formatted prefixes, are protected. F-string replacement expressions are not parsed. |
| C/C++/Java/C#/Go/Rust/Swift/Kotlin/Scala/Dart/Groovy/D/Solidity | // and /* */ | Basic quoted strings; dialect-specific raw literals may need additional rules. |
| HTML/XML/SVG | <!-- --> | Attribute strings protected. |
| CSS/SCSS/Less | /* */ | Quoted strings protected. |
| SQL | -- and /* */ | Dialect-specific quoting is not parsed. |
| Ruby/PHP/Shell/PowerShell/YAML/Dockerfile/R/Lua/Haskell/Julia/Nim/MATLAB/Fortran/Lisp/Erlang/Elixir/Prolog/Pascal/VB/Batch/Assembly/COBOL/HCL | Profile-specific | Conservative lexical behavior; verify language-specific edge cases. |
| Generic | Common line/block markers | Best-effort fallback only; select an explicit language profile. |

Python formatted strings are protected as one literal. Expressions within braces are not parsed, so comment-like text inside f-string expressions can remain unchanged. This is deliberate: avoiding accidental code deletion is safer than guessing the expression grammar.

Run `npm test` for the profile and regression suite. `npm run benchmark -- 2000000` runs an informational environment-dependent benchmark, not a CI threshold.

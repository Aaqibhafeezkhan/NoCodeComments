# Java and C# string handling

NoCodeComments uses a conservative lexical scanner, not a compiler or full language parser.

## Java text blocks

The Java profile recognizes triple-double-quoted text blocks. Comment-like sequences, quote characters and line breaks inside a text block are preserved byte-for-byte. An escaped quote is consumed before delimiter detection, so an escaped triple-quote sequence does not prematurely close the block. An unterminated text block is preserved through end of input. Ordinary Java string and character literals continue to use the existing scanner.

## C# string forms

The C# profile recognizes verbatim strings (`@"..."`), interpolated strings (`$"..." `), and interpolated-verbatim strings in either prefix order (`$@"..."` and `@$"..." `). Verbatim strings support doubled quotes. Interpolated strings support escaped braces (`{{` and `}}`) and balanced nested braces in interpolation expressions. Quoted strings and comments are skipped while locating the end of an interpolation expression, so nested object initializers and nested quoted strings do not terminate the outer string early.

For safety, an interpolated C# string is preserved as one lexical region. This means comments inside its interpolation expressions are preserved too; comment stripping resumes after the string closes. The scanner does not claim full C# grammar support. C# raw string literals (`"""...`), complex format strings with escaped braces, and all context-sensitive interpolation grammar are outside this change. Unterminated strings are preserved through end of input rather than guessed at.

These rules are covered by focused fixtures under `test/fixtures/` and regression tests under `test/`. Select the C# or Java language profile explicitly when using the scanner.

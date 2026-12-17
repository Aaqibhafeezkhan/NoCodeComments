import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

test('C# preserves comment markers and whitespace in a raw string literal', () => {
  const literal = 'var query = """\n    SELECT "// not a comment"\n    /* still part of the string */\n    """;';
  assert.equal(stripComments('// remove\n' + literal + ' // remove\nvar x = 1; /* remove */', 'csharp'),
    '\n' + literal + ' \nvar x = 1; ');
});

test('C# raw strings with longer delimiters keep shorter quote runs as content', () => {
  const literal = 'var s = """"\n  """ // keep\n  "" /* keep */\n  """";';
  assert.equal(stripComments(literal + ' // remove', 'cs'), literal + ' ');
});

test('C# raw strings are closed by a quote run matching the opening length', () => {
  const literal = 'var s = """a "" b // keep"""';
  assert.equal(stripComments(literal + '/* remove */; // remove', 'csharp'), literal + '; ');
});

test('C# interpolated raw strings keep literal content and nested expressions', () => {
  const literal = 'var s = $"""\n  {name} // keep\n  {{literal}} /* keep */\n  {(a ? "}" : "x")} // keep\n  """;';
  assert.equal(stripComments(literal + ' // remove', 'csharp'), literal + ' ');
});

test('C# multi-dollar raw strings treat single braces as literal content', () => {
  const literal = 'var s = $$"""\n  { // keep\n  {{value}} /* keep */\n  } // keep\n  """;';
  assert.equal(stripComments(literal + ' // remove', 'csharp'), literal + ' ');
});

test('C# strips real comments directly after a raw string closing delimiter', () => {
  assert.equal(stripComments('var a = """x // keep"""// remove\nvar b = $"""y"""/* remove */;', 'csharp'),
    'var a = """x // keep"""\nvar b = $"""y""";');
});

test('C# keeps an unterminated raw string through end of input', () => {
  const source = 'var s = """\n  unfinished // keep\n  /* keep */';
  assert.equal(stripComments(source, 'csharp'), source);
});

test('C# regular and verbatim strings are unchanged next to raw strings', () => {
  assert.equal(stripComments('var a = ""; // remove\nvar b = @"x // keep"; // remove\nvar c = "a \\" // keep"; // remove', 'csharp'),
    'var a = ""; \nvar b = @"x // keep"; \nvar c = "a \\" // keep"; ');
});

test('C# raw strings keep quotes and comment markers on one line', () => {
  const literal = 'var s = """say "hi" // keep /* keep */ done""";';
  assert.equal(stripComments(literal + ' // remove', 'csharp'), literal + ' ');
});

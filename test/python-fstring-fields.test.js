import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

// Each line is followed by a comment, which is the only thing to remove.
const cases = [
  ['the same quotes in a field', 'x = f"{d["#"]} # keep"'],
  ['single quotes', "x = f'{d['#']} # keep'"],
  ['other quotes in a field', `x = f"{d['#']} # keep"`],
  ['nested f-strings', 'x = f"{f"{d["#"]} # keep"} # keep"'],
  ['a triple-quoted f-string', 'x = f"""{d["#"]}\n"# keep" {d["""#"""]}"""'],
  ['a comment with a quote in a field', 'x = f"{1 # it\'s kept\n} # keep"'],
  ['escaped braces', 'x = f"{{ # keep }}"'],
  ['escaped braces around a field', 'x = f"{{{d["#"]}}} # keep"'],
  ['a dictionary in a field', 'x = f"{ {"#": "}"}["#"] } # keep"'],
  ['a field in the format', 'x = f"{y:{"#"}>10} # keep"'],
  ['a quote as fill character', `x = f"{y:'#>10} # keep"`],
  ['a lambda in parentheses', 'x = f"{(lambda q: q)("#")!r:>9} # keep"'],
  ['an escaped quote', 'x = f"\\" # keep {d["#"]}"'],
  ['a backslash before a field', 'x = rf"\\{d["#"]} # keep"'],
  ['a named character', 'x = f"\\N{NUMBER SIGN} # keep {d["#"]}"'],
  ['a t-string', 'x = t"{d["#"]} # keep"'],
  ['two-letter prefixes', 'x = Rf"{d["#"]} # keep" + fR"{d["#"]} # keep"'],
];
for (const [label, code] of cases) {
  test(`Python f-string with ${label} is preserved`, () => {
    assert.equal(stripComments(`${code} # remove\ny = 1 # remove`, 'python'), `${code} \ny = 1 `);
  });
}

test('Python string without an f prefix has no fields', () => {
  assert.equal(stripComments('x = r"{" # remove\ny = "{" # remove', 'python'), 'x = r"{" \ny = "{" ');
});

test('Python f-string that is not closed keeps the remaining input', () => {
  for (const code of ['x = f"{d["#"]\ny = 1 # keep', 'x = f"{y}\ny = 1 # keep', 'x = f"""{y} # keep']) {
    assert.equal(stripComments(code, 'python'), code);
  }
});

test('Python f-strings nested very deeply do not exhaust the stack', () => {
  const code = 'f"{'.repeat(50000) + '1' + '}"'.repeat(50000);
  assert.equal(stripComments(`${code} # remove`, 'python'), `${code} `);
});

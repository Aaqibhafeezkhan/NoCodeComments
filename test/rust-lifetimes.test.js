import assert from 'node:assert/strict';
import test from 'node:test';
import { stripComments } from '../src/comment-stripper.js';

const cases = [
  ['named lifetime', "fn borrow<'a>(value: &'a str) -> &'a str { value }"],
  ['static lifetime', "const NAME: &'static str = \"example\";"],
  ['inferred lifetime', "let v: std::borrow::Cow<'_, str> = name;"],
  ['higher-ranked lifetime', "type F = for<'a> fn(&'a str) -> &'a str;"],
  ['Unicode name', "fn borrow<'λ>(value: &'λ str) -> &'λ str { value }"],
  ['raw lifetime', "fn borrow<'r#trait>(value: &'r#trait str) -> &'r#trait str { value }"],
  ['loop label', "'outer: loop { break 'outer; }"],
];

for (const [name, code] of cases) {
  test('Rust lifetime: ' + name, () => {
    assert.equal(stripComments(code + ' // remove\n', 'rust'), code + ' \n');
  });
}

test('Rust lifetimes do not hide block comments or comments before a later lifetime', () => {
  const source = "fn labeled<'a>(/* remove */ x: &'a str) { // remove\n  'outer: loop { break 'outer; }\n}\n";
  const expected = "fn labeled<'a>( x: &'a str) { \n  'outer: loop { break 'outer; }\n}\n";
  assert.equal(stripComments(source, 'rust'), expected);
});

test('Rust lifetimes do not change valid Unicode, escape, or byte character literals', () => {
  const literals = [
    "let alpha = 'x';",
    "let underscore = '_';",
    "let greek = 'λ';",
    "let smile = '🦀';",
    "let quote = '\\'';",
    "let escape = '\\n';",
    "let scalar = '\\u{0061}';",
    "let byte = b'/';",
  ];
  const source = literals.map(line => line + ' // remove').join('\n');
  assert.equal(stripComments(source, 'rust'), literals.map(line => line + ' ').join('\n'));
});

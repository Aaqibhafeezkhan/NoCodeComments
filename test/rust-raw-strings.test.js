import assert from 'node:assert/strict';
import test from 'node:test';
import { stripComments } from '../src/comment-stripper.js';

const cases = [
  ['no hashes, trailing backslash', 'r"// keep\\"'],
  ['one hash, embedded quote', 'r#"say " // keep\r\n/* keep */"#'],
  ['multiple hashes, partial closers', 'r###"a "## // keep\n"# /* keep */"###'],
  ['byte string without hashes', 'br"/* keep */\\"'],
  ['byte string with hashes', 'br##"a "# /* keep */ // keep\n"##'],
];

for (const [name, literal] of cases) {
  test('Rust raw string: ' + name, () => {
    const code = 'let s = ' + literal;
    assert.equal(stripComments(code + '/* remove */;// remove\n', 'rust'), code + ';\n');
  });
}

test('Rust preserves unterminated raw strings through the end of input', () => {
  const raw = 'br##"partial "# // keep\n/* keep */';
  assert.equal(stripComments('/* remove */' + raw, 'rs'), raw);
});

test('Rust raw prefixes do not match inside identifiers or affect other profiles', () => {
  for (const code of ['other#"text"', 'λbr#"text"']) {
    assert.equal(stripComments(code + '// remove', 'rust'), code);
  }
  assert.equal(stripComments('r#"text"// remove', 'c'), 'r#"text"');
});

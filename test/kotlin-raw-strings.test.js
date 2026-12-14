import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

test('Kotlin preserves quotes, interpolation and comment markers in multiline raw strings', () => {
  const raw = '"""first " // keep\r\n/* keep */ $name ${user.id}\nlast"""';
  assert.equal(stripComments('val s = ' + raw + ' /* remove */ // remove', 'kotlin'),
    'val s = ' + raw + '  ');
});

test('Kotlin raw strings may be empty or end with literal quotes or backslashes', () => {
  for (const raw of ['""""""', '"""say "hi""""', '"""path\\"""']) {
    assert.equal(stripComments(raw + '// remove', 'kt'), raw);
  }
});

test('Kotlin raw and escaped ordinary strings can share a line', () => {
  const code = String.raw`val a = "\" // keep"; val b = """a " /* keep */"""`;
  assert.equal(stripComments(code + ' // remove', 'kts'), code + ' ');
});

test('Kotlin keeps the rest of an unterminated raw string', () => {
  const raw = '"""start " // keep\n/* still text */';
  assert.equal(stripComments('/* remove */' + raw, 'kotlin'), raw);
});

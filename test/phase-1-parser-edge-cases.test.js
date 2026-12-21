import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

test('C++ preserves text after the first block comment terminator', () => {
  assert.equal(stripComments('a /* outer /* inner */ outer */ b', 'cpp'), 'a  outer */ b');
});
test('regex character classes containing comment markers stay intact', () => {
  assert.equal(stripComments('const rx = /[/*]\\//; // remove', 'javascript'), 'const rx = /[/*]\\//; ');
});
test('Visual Basic REM requires a keyword boundary', () => {
  assert.equal(stripComments('REM remove\nREMINDER keep', 'vb'), '\nREMINDER keep');
});
test('Batch REM requires a keyword boundary', () => {
  assert.equal(stripComments('REM remove\nREMOTE keep', 'batch'), '\nREMOTE keep');
});
test('unterminated strings are preserved conservatively', () => {
  assert.equal(stripComments('const value = "http://keep // not a comment', 'javascript'), 'const value = "http://keep // not a comment');
});

for (const language of ['javascript', 'typescript']) {
  test(`${language} treats Unicode separators as line terminators`, () => {
    assert.equal(
      stripComments('const before = 1; // remove\u2028const after = 2; // remove\u2029after();', language),
      'const before = 1; \u2028const after = 2; \u2029after();'
    );
  });

  test(`${language} preserves Unicode separators inside removed block comments`, () => {
    assert.equal(
      stripComments('before/* first\u2028second\u2029third */after', language),
      'before\u2028\u2029after'
    );
  });
}

test('other language profiles keep their existing line terminators', () => {
  assert.equal(stripComments('before // remove\u2028after', 'cpp'), 'before ');
});

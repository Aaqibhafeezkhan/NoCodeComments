import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

for (const quote of ["'", '"']) {
  const delimiter = quote.repeat(3);

  test(`Dart keeps quotes and comment markers in ${delimiter} strings`, () => {
    const literal = delimiter + 'one ' + quote + ' // keep\r\n/* keep */ two' + delimiter;
    assert.equal(stripComments('var s = ' + literal + '/* remove */; // remove', 'dart'),
      'var s = ' + literal + '; ');
  });

  test(`Dart skips escaped quotes before looking for the closing ${delimiter}`, () => {
    const literal = delimiter + 'escaped \\' + delimiter + ' // keep\nmore' + delimiter;
    assert.equal(stripComments(literal + '// remove', 'dart'), literal);
  });

  test(`Dart raw ${delimiter} strings can end with a literal backslash`, () => {
    for (const prefix of ['r', 'R']) {
      const literal = prefix + delimiter + quote + ' // keep\n/* keep */ \\' + delimiter;
      assert.equal(stripComments(literal + '/* remove */next()', 'dart'), literal + 'next()');
    }
  });

  test(`Dart keeps unterminated ${delimiter} strings through the end of input`, () => {
    for (const prefix of ['', 'r']) {
      const literal = prefix + delimiter + 'one ' + quote + ' // keep\n/* still text */';
      assert.equal(stripComments('/* remove */' + literal, 'dart'), literal);
    }
  });
}

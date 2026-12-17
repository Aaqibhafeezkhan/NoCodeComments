import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

for (const quote of ["'", '"']) {
  const delimiter = quote.repeat(3);

  test(`Groovy keeps comment markers and line breaks inside ${delimiter} strings`, () => {
    const literal = delimiter + 'one // keep\r\n/* keep */ two' + delimiter;
    const input = '// remove\ndef s = ' + literal + ' /* remove */\ndef t = 1 // remove';
    assert.equal(stripComments(input, 'groovy'), '\ndef s = ' + literal + ' \ndef t = 1 ');
  });

  test(`Groovy skips escaped quotes before looking for the closing ${delimiter}`, () => {
    const literal = delimiter + 'escaped \\' + delimiter + ' // keep\nmore' + delimiter;
    assert.equal(stripComments(literal + '// remove', 'groovy'), literal);
  });

  test(`Groovy keeps quotes inside ${delimiter} strings and resumes stripping after them`, () => {
    const literal = delimiter + 'a ' + quote + ' b ' + quote + quote + ' // keep' + delimiter;
    assert.equal(stripComments('def s = ' + literal + ' // remove\n/* remove */def u = 2', 'groovy'),
      'def s = ' + literal + ' \ndef u = 2');
  });

  test(`Groovy keeps an unterminated ${delimiter} string through end of input`, () => {
    const source = 'def s = ' + delimiter + 'unfinished // keep\n/* keep */';
    assert.equal(stripComments(source, 'groovy'), source);
  });
}

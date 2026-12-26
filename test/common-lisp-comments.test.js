import test from 'node:test';
import assert from 'node:assert/strict';
import { detectLanguageByFilename } from '../src/languages.js';
import { stripComments } from '../src/comment-stripper.js';

const strip = source => stripComments(source, 'commonlisp');

test('Common Lisp removes nested, adjacent and multiline block comments', () => {
  assert.equal(strip('(a #| one #| two |# three |# b)'), '(a  b)');
  assert.equal(strip('(a #|one|##|two|# b)'), '(a  b)');
  assert.equal(strip('(a)#|one|#(b)'), '(a)(b)');
  assert.equal(strip('(a #| "one\r\n; two |#\n b) ; three'), '(a \r\n\n b) ');
});

test('Common Lisp leaves everything from an unterminated block comment on', () => {
  for (const comment of ['#| open', '#| open #| closed |# ; keep', '#|#']) {
    assert.equal(strip(`(a) ; remove\n${comment}`), `(a) \n${comment}`);
  }
});

test('Common Lisp keeps comment markers in strings, characters and symbols', () => {
  for (const source of [
    '(print "#| keep |# ; keep \\" ; keep")',
    '(list #\\; #\\" #\\| #\\#)',
    '(list |a;b| |a "b| |#| |a \\| ; b|)',
    '(list a#|b;c| d)',
    '(list a\\;b)',
  ]) {
    assert.equal(strip(`${source} ; remove`), `${source} `);
  }
});

test('Common Lisp filenames use the Common Lisp profile', () => {
  for (const name of ['a.lisp', 'a.LSP', 'src/a.cl']) assert.equal(detectLanguageByFilename(name), 'commonlisp', name);
});

test('Scheme and Clojure keep their behavior', () => {
  for (const name of ['a.scm', 'a.clj', 'a.cljs']) assert.equal(detectLanguageByFilename(name), 'lisp', name);
  assert.equal(stripComments('(a #| b |# c) ; remove', 'lisp'), '(a #| b |# c) ');
});

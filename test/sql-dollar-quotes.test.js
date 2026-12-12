import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

test('SQL preserves multiline dollar quotes and removes surrounding comments', () => {
  const literal = "$$Dianne's -- keep\r\n/* keep */ $$";
  assert.equal(stripComments('/* remove */ SELECT ' + literal + '; -- remove', 'sql'), ' SELECT ' + literal + '; ');
});

test('SQL closes only on the exact tag, including after a backslash', () => {
  const literal = '$_fn2$BEGIN $q$-- keep$q$\n$_FN2$ /* keep */ \\$_fn2$';
  assert.equal(stripComments('DO ' + literal + '; /* remove */', 'sql'), 'DO ' + literal + '; ');
});

test('SQL handles consecutive literals and non-ASCII tags', () => {
  const sql = 'SELECT $$-- keep$$, $名$/* keep */$名$;';
  assert.equal(stripComments(sql + '-- remove', 'sql'), sql);
});

test('SQL preserves unterminated dollar quotes through the end of input', () => {
  for (const sql of ['SELECT $$-- keep', 'SELECT $body$ /* keep */ $other$\n-- keep']) {
    assert.equal(stripComments(sql, 'sql'), sql);
  }
});

test('SQL identifiers and positional parameters do not open dollar quotes', () => {
  const sql = 'SELECT field$tag$, x$$, $1, $2bad$, $not-a-tag$ ';
  assert.equal(stripComments(sql + '-- remove', 'sql'), sql);
});

test('other profiles do not treat dollar signs as quotes', () => {
  assert.equal(stripComments('$$ /* remove */ $$', 'javascript'), '$$  $$');
});

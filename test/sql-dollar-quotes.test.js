import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';
import { detectLanguageByFilename } from '../src/languages.js';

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

test('PL/SQL files retain inquiry directives without hiding later comments', () => {
  assert.equal(detectLanguageByFilename('query.SQL'), 'sql');
  for (const [file, directive] of [
    ['build.pls', '$IF $$DEBUG $THEN'],
    ['pkg.pkb', 'line_no := $$PLSQL_LINE;'],
    ['pkg.PKS', 'name CONSTANT VARCHAR2(32) := $$PLSQL_UNIT;']
  ]) {
    const language = detectLanguageByFilename(file);
    assert.equal(language, 'plsql');
    assert.equal(stripComments(directive + ' -- remove\nNULL; /* remove */', language), directive + ' \nNULL; ');
  }
});

test('a MySQL DELIMITER command leaves comments in the procedure removable', () => {
  const sql = "DELIMITER $$\nCREATE PROCEDURE p()\nBEGIN\n  SELECT '-- keep'; -- remove\nEND$$\nDELIMITER ;";
  assert.equal(stripComments(sql, 'sql'), sql.replace('-- remove', ''));
});

test('standalone delimiter commands switch dollar quoting off and back on', () => {
  const sql = '  delimiter\t$$ \r\nSELECT 1; /* remove */\r\n$$\r\nDELIMITER ;\r\nSELECT $$-- keep$$; -- remove';
  assert.equal(stripComments(sql, 'sql'), sql.replace('/* remove */', '').replace('-- remove', ''));
});

test('delimiter text inside strings and comments does not switch SQL dialects', () => {
  const prefix = "SELECT '\nDELIMITER $$\n', $body$\nDELIMITER $$\n$body$;\n";
  const literal = 'SELECT $$-- keep$$;';
  const sql = prefix + '/*\nDELIMITER $$\n*/\n-- DELIMITER $$\n' + literal + ' -- remove';
  assert.equal(stripComments(sql, 'sql'), prefix + '\n\n\n\n' + literal + ' ');
});

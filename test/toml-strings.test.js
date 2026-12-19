import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';
import { detectLanguageByFilename } from '../src/languages.js';

test('TOML files select the TOML profile', () => {
  assert.equal(detectLanguageByFilename('Cargo.toml'), 'toml');
  assert.equal(detectLanguageByFilename('config/APP.TOML'), 'toml');
});

test('TOML escapes quotes in basic strings and treats backslashes literally in single quotes', () => {
  const basic = 'title = "She said \\"#keep\\"" ';
  const literal = "path = 'C:\\#keep\\' ";
  assert.equal(stripComments(basic + '# remove\n' + literal + '# remove', 'toml'), basic + '\n' + literal);
});

test('TOML preserves multiline values and strips comments after the closing quotes', () => {
  for (const value of [
    '"""first\r\n# keep \\""" also # keep\r\nlast"""',
    "'''first\n# keep ''\nlast\\'''",
    '""""quoted # text""""',
    "'''''two quotes # each side'''''",
  ]) {
    const line = 'text = ' + value + ' ';
    assert.equal(stripComments(line + '# remove', 'toml'), line);
  }
});

test('TOML preserves the remainder after an unclosed or ambiguous string', () => {
  for (const source of [
    'x = "unclosed\nnext = "# keep"',
    "x = 'unclosed\nnext = '# keep'",
    'x = """unclosed\n# keep',
    "x = '''unclosed\n# keep",
    'x = """ambiguous"""""" # keep',
  ]) {
    assert.equal(stripComments(source, 'toml'), source);
  }
});

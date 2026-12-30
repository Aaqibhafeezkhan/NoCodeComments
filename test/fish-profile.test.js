import test from 'node:test';
import assert from 'node:assert/strict';
import { detectLanguageByFilename, getProfiles } from '../src/languages.js';
import { stripComments } from '../src/comment-stripper.js';

test('Fish files resolve to a dedicated discoverable profile', () => {
  assert.equal(detectLanguageByFilename('config.fish'), 'fish');
  assert.equal(detectLanguageByFilename('functions/cleanup.FISH'), 'fish');
  assert.equal(detectLanguageByFilename('script.sh'), 'shell');
  assert.ok(getProfiles().some(({ id, name }) => id === 'fish' && name === 'Fish'));
});

test('Fish strips comments outside quotes and escaped hashes', () => {
  const source = [
    '# top-level comment',
    'set greeting "hello # world" # trailing comment',
    "set quoted 'it\\'s # literal' # trailing comment",
    'echo \\# literal # trailing comment',
    'echo \\\\# after escaped backslash',
    'echo (string match "#pattern" "$value") # trailing comment',
    '',
  ].join('\n');
  const expected = [
    '',
    'set greeting "hello # world" ',
    "set quoted 'it\\'s # literal' ",
    'echo \\# literal ',
    'echo \\\\',
    'echo (string match "#pattern" "$value") ',
    '',
  ].join('\n');
  assert.equal(stripComments(source, 'fish'), expected);
});

test('Fish preserves comments markers inside multiline strings and block constructs', () => {
  const source = [
    'function greet',
    '  set message "first line',
    '# still part of the string',
    'third line" # trailing comment',
    '  # comment inside function',
    '  echo "$message"',
    'end',
    'begin',
    "  echo '# inside begin'",
    '  # comment inside begin',
    'end',
    '',
  ].join('\n');
  const expected = [
    'function greet',
    '  set message "first line',
    '# still part of the string',
    'third line" ',
    '  ',
    '  echo "$message"',
    'end',
    'begin',
    "  echo '# inside begin'",
    '  ',
    'end',
    '',
  ].join('\n');
  assert.equal(stripComments(source, 'fish'), expected);
});

test('Fish preserves escaped line continuations before stripping the next line comment', () => {
  const source = 'echo first \\\n  second # trailing comment\n';
  assert.equal(stripComments(source, 'fish'), 'echo first \\\n  second \n');
});

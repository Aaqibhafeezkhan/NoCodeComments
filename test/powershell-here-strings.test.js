import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

test('PowerShell preserves apostrophes and comment markers in a single-quoted here-string', () => {
  const literal = `$message = @'
It's a heading
# keep this line
<# keep #> // and /* this */
'@`;
  const source = literal + ' # remove\nWrite-Output $message # remove';
  assert.equal(stripComments(source, 'powershell'), literal + ' \nWrite-Output $message ');
});

test('PowerShell closes a double-quoted here-string only at a matching line start', () => {
  const literal = [
    '$text = @" \t',
    'Hello, "$name"!',
    "'@",
    '  "@ # indented',
    'inside "@ # keep',
    '"@',
  ].join('\r\n');
  const source = literal + '.Trim() <# remove #>\r\n# remove\r\n';
  assert.equal(stripComments(source, 'powershell'), literal + '.Trim() \r\n\r\n');
});

test('PowerShell keeps an unterminated here-string through the end of the input', () => {
  const literal = '$text = @"\nA stray " in the text\n# keep\n<# keep #>';
  assert.equal(stripComments('# remove\n' + literal, 'powershell'), '\n' + literal);
});

test('PowerShell accepts empty here-strings and carriage returns', () => {
  const source = "$empty = @'\r'@ # remove\r$value = @'\rit's # literal\r'@ # remove";
  assert.equal(stripComments(source, 'powershell'), "$empty = @'\r'@ \r$value = @'\rit's # literal\r'@ ");
});

test('PowerShell requires a line break after the here-string header', () => {
  const source = '$value = @"same line" # remove\nWrite-Output $value # remove';
  assert.equal(stripComments(source, 'powershell'), '$value = @"same line" \nWrite-Output $value ');
});

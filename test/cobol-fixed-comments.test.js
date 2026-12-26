import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

// Columns 1-6 (indices 0-5) are the sequence area, column 7 (index 6) is
// the indicator area. A '*' or '/' there marks a fixed-format comment
// record; the cobol-fixed profile must be selected explicitly.

test('cobol-fixed removes a comment record marked with * in column 7', () => {
  const code = `      * this is a comment record
000010 DISPLAY 'x'.
`;
  assert.equal(stripComments(code, 'cobol-fixed'), `\n000010 DISPLAY 'x'.\n`);
});

test('cobol-fixed removes a page-eject comment record marked with / in column 7', () => {
  const code = `      / this ejects a page
000010 DISPLAY 'x'.
`;
  assert.equal(stripComments(code, 'cobol-fixed'), `\n000010 DISPLAY 'x'.\n`);
});

test('cobol-fixed preserves non-comment records and their sequence/indicator columns', () => {
  const code = `000010 DISPLAY X *> inline note.
000020 DISPLAY Y.
`;
  assert.equal(stripComments(code, 'cobol-fixed'), `000010 DISPLAY X 
000020 DISPLAY Y.
`);
});

test('cobol-fixed preserves blank lines', () => {
  const code = `000010 DISPLAY X.

000020 DISPLAY Y.
`;
  assert.equal(stripComments(code, 'cobol-fixed'), code);
});

test('cobol-fixed preserves ambiguous lines rather than guessing', () => {
  const code = `      01  *not a comment record
* free-format-looking line
short
`;
  assert.equal(stripComments(code, 'cobol-fixed'), code);
});

test('cobol-fixed leaves free-format input unchanged', () => {
  const code = `*> comment line
MOVE 1 TO X *> inline.
`;
  assert.equal(stripComments(code, 'cobol-fixed'), stripComments(code, 'cobol'));
});

test('cobol profile keeps inline *> handling and is unaffected by fixed-format records', () => {
  const code = `*> comment line
MOVE 1 TO X *> inline.
      * this stays under the base cobol profile
`;
  assert.equal(stripComments(code, 'cobol'), `\nMOVE 1 TO X 
      * this stays under the base cobol profile
`);
});

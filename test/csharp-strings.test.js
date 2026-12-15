import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { stripComments } from '../src/comment-stripper.js';

const fixture = (name) => readFile(new URL(name, import.meta.url), 'utf8');

test('C# preserves verbatim and interpolated literal portions with nested expressions', async () => {
  const [input, expected] = await Promise.all([
    fixture('./fixtures/csharp-strings.input.cs'),
    fixture('./fixtures/csharp-strings.expected.cs'),
  ]);
  assert.equal(stripComments(input, 'csharp'), expected);
});

test('C# preserves an unterminated interpolated verbatim string conservatively', () => {
  const source = 'var text = $@"unfinished // keep\n/* keep */';
  assert.equal(stripComments(source, 'cs'), source);
});

test('C# ordinary escaped strings keep their existing behavior', () => {
  const source = 'var text = "quote: \\" // keep"; // remove';
  assert.equal(stripComments(source, 'csharp'), 'var text = "quote: \\" // keep"; ');
});

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { stripComments } from '../src/comment-stripper.js';

const fixture = (name) => readFile(new URL(name, import.meta.url), 'utf8');

test('Java text blocks preserve comment markers, quotes and escaped triple quotes', async () => {
  const [input, expected] = await Promise.all([
    fixture('./fixtures/java-text-blocks.input.java'),
    fixture('./fixtures/java-text-blocks.expected.java'),
  ]);
  assert.equal(stripComments(input, 'java'), expected);
});

test('Java preserves an unterminated text block conservatively', () => {
  const source = 'String value = """\n// keep\n/* keep */';
  assert.equal(stripComments(source, 'java'), source);
});

test('ordinary Java strings and character literals still strip surrounding comments', () => {
  const source = 'String url = "https://example.test//keep"; // remove\nchar quote = \'"\'; /* remove */';
  assert.equal(stripComments(source, 'java'), 'String url = "https://example.test//keep"; \nchar quote = \'"\'; ');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { stripComments } from '../src/comment-stripper.js';

const strip = (lines) => stripComments(lines.join('\n'), 'yaml');

test('YAML block scalar: keep # lines inside literal and folded content', () => {
  const source = [
    'description: |',
    '  # This heading is part of the value',
    '  Keep this line too.',
    'summary: >',
    '  First line',
    '  # Also literal block content',
    '  Final line',
    '# This is an actual YAML comment',
    'name: demo # remove',
  ];
  assert.equal(strip(source), [...source.slice(0, 7), '', 'name: demo '].join('\n'));
});

test('YAML block scalar: chomping and indentation indicators in either order', () => {
  for (const header of ['|-', '|+', '>-', '>+', '|2', '>2', '|2-', '|-2', '>+2', '>2+']) {
    const source = [`key: ${header}`, '    # keep', '    text', '# remove', 'next: 1'];
    assert.equal(strip(source), [...source.slice(0, 3), '', 'next: 1'].join('\n'), header);
  }
});

test('YAML block scalar: strip a comment on the header line only', () => {
  const source = ['key: | # remove', '  # keep', 'next: 1 # remove'];
  assert.equal(strip(source), ['key: | ', '  # keep', 'next: 1 '].join('\n'));
});

test('YAML block scalar: end at a less-indented comment in a nested mapping', () => {
  const source = [
    'outer:',
    '  inner: >-',
    '    # keep',
    '',
    '    # keep after a blank line',
    '  # remove',
    '  other: 1 # remove',
  ];
  assert.equal(strip(source), [...source.slice(0, 5), '  ', '  other: 1 '].join('\n'));
});

test('YAML block scalar: a comment right after the scalar ends is still removed', () => {
  const source = ['key: |', '  text', '# remove', '  # also remove'];
  assert.equal(strip(source), ['key: |', '  text', '', '  '].join('\n'));
});

test('YAML block scalar: sequence entries, tags and anchors', () => {
  const source = [
    'steps:',
    '  - run: |',
    '      # keep',
    '      echo hi',
    '  - |',
    '    # keep',
    '  - !!str &note >',
    '    # keep',
    '  # remove',
  ];
  assert.equal(strip(source), [...source.slice(0, 8), '  '].join('\n'));
});

test('YAML block scalar: explicit indentation is relative to the owning node', () => {
  // `- |1` content starts one column right of the dash; `- key: |2` two right of the key.
  const source = ['- |1', '  # keep', '- key: |2', '     # keep', '  # remove'];
  assert.equal(strip(source), [...source.slice(0, 4), '  '].join('\n'));
});

test('YAML block scalar: an empty scalar leaves the following comment alone', () => {
  const source = ['key: |', '# remove', 'next: 1'];
  assert.equal(strip(source), ['key: |', '', 'next: 1'].join('\n'));
});

test('YAML block scalar: keep CRLF line endings', () => {
  const source = 'key: >\r\n  # keep\r\n# remove\r\nnext: 1\r\n';
  assert.equal(stripComments(source, 'yaml'), 'key: >\r\n  # keep\r\n\r\nnext: 1\r\n');
});

test('YAML block scalar: | and > inside plain values are not block scalars', () => {
  const source = ['cmd: cat a | sort # remove', 'cmp: a > b # remove', 'pipe: |x # remove'];
  assert.equal(strip(source), ['cmd: cat a | sort ', 'cmp: a > b ', 'pipe: |x '].join('\n'));
});

test('YAML block scalar: other languages keep treating | and > as code', () => {
  assert.equal(stripComments('x: |\n  # remove', 'python'), 'x: |\n  ');
});

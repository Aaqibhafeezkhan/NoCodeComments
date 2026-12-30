import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

test('TypeScript preserves supported file and statement directives in place', () => {
  const source = [
    '// @ts-check',
    '// ordinary file note',
    'const value: string = "ok"; // trailing ordinary comment',
    '  // @ts-ignore -- intentional type mismatch',
    'const ignored: number = "not a number";',
    '// @ts-expect-error: expected error',
    'const expected: number = "also wrong";',
    '// @ts-nocheck',
    '// note mentioning @ts-ignore is not a directive',
    '// @ts-checking is not a directive',
    '// @ts-ignore-extra is not a directive',
    '',
  ].join('\n');
  const expected = [
    '// @ts-check',
    '',
    'const value: string = "ok"; ',
    '  // @ts-ignore -- intentional type mismatch',
    'const ignored: number = "not a number";',
    '// @ts-expect-error: expected error',
    'const expected: number = "also wrong";',
    '// @ts-nocheck',
    '',
    '',
    '',
    '',
  ].join('\n');
  assert.equal(stripComments(source, 'typescript'), expected);
});

test('JavaScript keeps its existing behavior and strips TypeScript directive comments', () => {
  const source = '// @ts-check\n// @ts-ignore\nconst value = 1;\n';
  assert.equal(stripComments(source, 'javascript'), '\n\nconst value = 1;\n');
});

test('TSX uses the TypeScript directive profile while JSX remains JavaScript', () => {
  const source = '// @ts-expect-error\nconst view = <div />; // remove\n';
  assert.equal(stripComments(source, 'tsx'), '// @ts-expect-error\nconst view = <div />; \n');
  assert.equal(stripComments(source, 'jsx'), '\nconst view = <div />; \n');
});

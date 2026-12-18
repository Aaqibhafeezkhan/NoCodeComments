import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

test('jsx removes the whole comment expression container', () => {
  const input = '<div>\n  {/* layout note */}\n  <p>Hello</p>\n</div>';
  assert.equal(stripComments(input, 'jsx'), '<div>\n  \n  <p>Hello</p>\n</div>');
});

test('tsx removes a multiline comment container and keeps line breaks', () => {
  const input = '<section>{/*\n  note\n*/}<span>Hi</span></section>';
  assert.equal(stripComments(input, 'tsx'), '<section>\n\n<span>Hi</span></section>');
});

test('jsx keeps real expression containers', () => {
  const input = '<div>{user.name}{condition ? <A /> : <B />}</div>';
  assert.equal(stripComments(input, 'jsx'), input);
});

test('javascript keeps the braces of an object literal holding only a comment', () => {
  assert.equal(stripComments('const x = {/* note */};', 'javascript'), 'const x = {};');
  assert.equal(stripComments('function f() { return {/* note */}; }', 'typescript'),
    'function f() { return {}; }');
});

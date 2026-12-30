import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

const keep = { preserveToolchainDirectives: true };

for (const language of ['javascript', 'typescript']) {
  test(`${language}: applies the toolchain allowlist inside template expressions`, () => {
    const text = '`/* literal */ ${/*#__PURE__*/ make() /* remove */}';
    const nested = ' ${`inner ${// @vite-ignore\r\nload()}`}';
    const source = text + nested + '`';
    assert.equal(stripComments(source, language), '`/* literal */ ${ make() } ${`inner ${\r\nload()}`}`');
    assert.equal(stripComments(source, language, keep), text.replace('/* remove */', '') + nested + '`');
  });
}

test('an ordinary comment in the same interpolation still separates tokens', () => {
  const source = '`${typeof/* note */thing} ${/* webpackChunkName: "notes" */ import(path)}`';
  assert.equal(stripComments(source, 'javascript', keep), source.replace('/* note */', ' '));
});

test('a directive in an unfinished template does not cause partial edits', () => {
  const source = '`text ${/* @__PURE__ */ call() /* keep until closed */}';
  assert.equal(stripComments(source, 'typescript', keep), source);
});

for (const language of ['jsx', 'tsx']) {
  test(`${language}: preserves a directive but strips its neighbours in a JSX container`, () => {
    const source = '<div>{/* first *//* istanbul ignore next *//* last */}{/* ordinary */}</div>';
    assert.equal(stripComments(source, language), '<div></div>');
    assert.equal(stripComments(source, language, keep), '<div>{/* istanbul ignore next */}</div>');
  });
}

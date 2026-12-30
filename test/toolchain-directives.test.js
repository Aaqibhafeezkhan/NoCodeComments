import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

const keep = { preserveToolchainDirectives: true };

for (const language of ['javascript', 'jsx', 'typescript', 'tsx']) {
  test(`${language}: keeps toolchain directives verbatim and strips ordinary comments`, () => {
    const source = [
      '// ordinary comment',
      'const a = /* @__PURE__ */ build(); /* remove */',
      'const b = /*#__PURE__*/ build();',
      'const c = /*\t#__PURE__  */ build();',
      '  // #__PURE__',
      '// @__PURE__  ',
      '  //# sourceMappingURL=bundle.js.map  ',
      '',
    ].join('\r\n');
    const expected = [
      '',
      'const a = /* @__PURE__ */ build(); ',
      'const b = /*#__PURE__*/ build();',
      'const c = /*\t#__PURE__  */ build();',
      '  // #__PURE__',
      '// @__PURE__  ',
      '  //# sourceMappingURL=bundle.js.map  ',
      '',
    ].join('\r\n');
    assert.equal(stripComments(source, language, keep), expected);
  });
}

test('PURE annotations require the option to be true', () => {
  const source = '// #__PURE__\nconst value = /* @__PURE__ */ build();\n//# sourceMappingURL=bundle.js.map\n';
  const expected = '\nconst value =  build();\n//# sourceMappingURL=bundle.js.map\n';
  assert.equal(stripComments(source, 'javascript'), expected);
  for (const value of [false, 'true', 1]) {
    assert.equal(stripComments(source, 'javascript', { preserveToolchainDirectives: value }), expected);
  }
});

test('similar comments are still stripped with the option enabled', () => {
  for (const comment of [
    '/* __PURE__ */',
    '/* @__PURE__ build annotation */',
    '/* not #__PURE__ */',
    '/* @__PURE___ */',
    '// @__PURE__ build annotation',
    '// sourceMappingURL=bundle.js.map',
    '//# sourceMappingURL=',
  ]) {
    assert.equal(stripComments(`run();${comment}\n`, 'javascript', keep), 'run();\n', comment);
  }
});

test('preserves directive text in literals and handles real comments in template expressions', () => {
  const literals = [
    'const a = "/* @__PURE__ */";',
    "const b = '//# sourceMappingURL=bundle.js.map';",
    'const c = `/*#__PURE__*/',
    '//# sourceMappingURL=bundle.js.map`;',
    '',
  ].join('\n');
  const source = literals + 'const d = `${/*#__PURE__*/ build() /* remove */}`;';
  const expected = literals + 'const d = `${/*#__PURE__*/ build() }`;';
  assert.equal(stripComments(source, 'javascript', keep), expected);
});

test('JSX retains the annotation without keeping the other comments in its container', () => {
  const source = '<div>{/*#__PURE__*//* remove */}</div>';
  assert.equal(stripComments(source, 'tsx'), '<div></div>');
  assert.equal(stripComments(source, 'tsx', keep), '<div>{/*#__PURE__*/}</div>');
});

test('enabling toolchain directives does not change existing TypeScript directive handling', () => {
  const source = '// @ts-ignore\nrun();\n';
  assert.equal(stripComments(source, 'tsx', keep), source);
  assert.equal(stripComments(source, 'jsx', keep), '\nrun();\n');
});

test('PURE annotations are removed in other language profiles', () => {
  const source = '/* @__PURE__ */\n/*#__PURE__*/\n';
  for (const language of ['c', 'css']) {
    assert.equal(stripComments(source, language, keep), '\n\n', language);
  }
  assert.equal(stripComments('//# sourceMappingURL=bundle.js.map\n', 'c', keep), '\n');
});

test('the option leaves regex literals and incomplete templates alone', () => {
  const pattern = String.raw`const pattern = /\/\*#__PURE__\*\//;`;
  assert.equal(stripComments(pattern, 'javascript', keep), pattern);
  const unfinished = '`text ${/*#__PURE__*/ call() /* pending */';
  assert.equal(stripComments(unfinished, 'typescript', keep), unfinished);
  const comment = 'start(); /* @__PURE__';
  assert.equal(stripComments(comment, 'javascript', keep), stripComments(comment, 'javascript'));
});

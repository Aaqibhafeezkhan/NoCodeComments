import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

for (const language of ['javascript', 'typescript']) {
  test(`${language}: keeps source map comments`, () => {
    for (const directive of [
      '//# sourceMappingURL=file.js.map',
      '//@ sourceMappingURL=file.js.map',
      '//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozfQ==',
      '/*# sourceMappingURL=file.js.map */',
      "//# sourceMappingURL=it's.js.map",
      "/*# sourceMappingURL=it's.js.map */",
    ]) {
      for (const code of [`run();\n${directive}`, `run();\r\n${directive}\r\n`, `run();${directive}\n`, directive]) {
        assert.equal(stripComments(code, language), code);
      }
    }
  });

  test(`${language}: removes the other comments around one`, () => {
    assert.equal(
      stripComments('// a\nrun(); /* b */\n//# sourceMappingURL=file.js.map\n// c\n', language),
      '\nrun(); \n//# sourceMappingURL=file.js.map\n\n',
    );
  });

  test(`${language}: removes comments that only mention a source map`, () => {
    for (const comment of [
      '// sourceMappingURL=file.js.map',
      '//# sourceMappingURL=',
      '/*# sourceMappingURL=*/',
      '//# sourceMappingURL=file.js.map is added by the build',
      '//# see sourceMappingURL=file.js.map',
      '/* //# sourceMappingURL=file.js.map */',
      '/*# sourceMappingURL=a.map b */',
    ]) {
      assert.equal(stripComments(`run();${comment}\n`, language), 'run();\n', comment);
    }
  });

  test(`${language}: leaves the text in strings, templates and regular expressions alone`, () => {
    const code = [
      'const a = "//# sourceMappingURL=a.js.map"; ',
      "const b = '/*# sourceMappingURL=b.css.map */';",
      'const c = `//# sourceMappingURL=${name}.map`;',
      'const d = /[#@] sourceMappingURL=/;',
    ].join('\n');
    assert.equal(stripComments(code, language), code);
  });
}

test('css: keeps the block form and removes other comments', () => {
  const code = 'a{color:red}\r\n/*# sourceMappingURL=file.css.map */\r\n';
  assert.equal(stripComments(code, 'css'), code);
  assert.equal(stripComments('a{color:red}/*# sourceMappingURL=file.css.map*/', 'css'), 'a{color:red}/*# sourceMappingURL=file.css.map*/');
  assert.equal(stripComments(`/* x */${code}`, 'css'), code);
  assert.equal(stripComments("/*# sourceMappingURL=it's.css.map */", 'css'), "/*# sourceMappingURL=it's.css.map */");
  const text = 'a::after{content:"/*# sourceMappingURL=file.css.map */"}';
  assert.equal(stripComments(text, 'css'), text);
});

test('other languages still remove the text', () => {
  assert.equal(stripComments('int a;\n//# sourceMappingURL=file.js.map\n', 'c'), 'int a;\n\n');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

test('C++ preserves embedded quotes and comments until the exact raw string terminator', () => {
  const raw = 'R"tag(first " quote /* keep */ // keep\r\n)Tag" )" // still here\n)tag"';
  assert.equal(stripComments('auto s = ' + raw + '/* remove */;\nint main() {} // remove', 'cpp'),
    'auto s = ' + raw + ';\nint main() {} ');
});

test('C++ supports empty raw delimiters and each encoding prefix', () => {
  for (const prefix of ['', 'u8', 'u', 'U', 'L']) {
    const raw = prefix + 'R"(" // keep\n/* keep */\\)"';
    assert.equal(stripComments(raw + '// remove', 'cc'), raw);
  }
});

test('C++ allows punctuation and up to sixteen characters in a raw delimiter', () => {
  const raw = 'R"abcdefghijklmn!#(" // keep)abcdefghijklmn!#"';
  assert.equal(stripComments(raw + '/* remove */R"()"// remove', 'cxx'), raw + 'R"()"');
});

test('C++ preserves an unterminated raw string through end of input', () => {
  const raw = 'R"end(" /* keep */ )other" // keep';
  assert.equal(stripComments('/* remove */' + raw, 'cpp'), raw);
});

test('C++ rejects invalid raw delimiters and prefixes embedded in identifiers', () => {
  for (const opening of ['R"not valid(', 'R"bad\\tag(', 'R"bad)tag(', 'R"abcdefghijklmnopq(',
    'nameR"tag(', 'nameu8R"tag(']) {
    const code = opening + 'text"';
    assert.equal(stripComments(code + '// remove', 'cpp'), code);
  }
});

test('ordinary quoted strings and other language profiles keep their usual rules', () => {
  const code = 'auto s = "R\\"tag(// keep";';
  assert.equal(stripComments(code + '// remove', 'cpp'), code);
  assert.equal(stripComments('R"tag(text"// remove', 'c'), 'R"tag(text"');
});

test('CUDA sources keep raw strings and lose their comments', () => {
  const source = [
    '__global__ void blur(float *out) { // remove',
    '  out[threadIdx.x] = 0.5f; /* remove */',
    '}',
    'const char *ptx = R"ptx(// keep /* keep */)ptx";',
    'blur<<<blocks, 256>>>(out); // remove',
  ].join('\n');
  const expected = [
    '__global__ void blur(float *out) { ',
    '  out[threadIdx.x] = 0.5f; ',
    '}',
    'const char *ptx = R"ptx(// keep /* keep */)ptx";',
    'blur<<<blocks, 256>>>(out); ',
  ].join('\n');
  for (const alias of ['cu', 'cuh']) assert.equal(stripComments(source, alias), expected);
});

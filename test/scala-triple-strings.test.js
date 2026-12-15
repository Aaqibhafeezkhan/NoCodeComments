import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

test('Scala preserves multiline triple-quoted strings and removes comments after them', () => {
  const input = `val payload = """a "quoted" value // keep
/* keep this text */
still part of the string""" // remove
println(payload) // remove`;
  const expected = `val payload = """a "quoted" value // keep
/* keep this text */
still part of the string"""\x20
println(payload)\x20`;

  assert.equal(stripComments(input, 'scala'), expected);
});

test('Scala preserves an unescaped quote inside a triple-quoted string', () => {
  const input = `val payload = """a " quote // keep
/* keep this text */
still part of the string""" // remove`;
  const expected = `val payload = """a " quote // keep
/* keep this text */
still part of the string"""\x20`;

  assert.equal(stripComments(input, 'scala'), expected);
});

test('Scala preserves an unterminated triple-quoted string through end of input', () => {
  const input = `val payload = """unterminated // keep
/* still part of the string */`;

  assert.equal(stripComments(input, 'scala'), input);
});

test('Scala treats backslashes literally inside triple-quoted strings', () => {
  const input = `val payload = """ends with slash \\""" // remove
println(payload) // remove`;
  const expected = `val payload = """ends with slash \\"""\x20
println(payload)\x20`;

  assert.equal(stripComments(input, 'scala'), expected);
});

test('Scala ordinary strings and character literals still protect their contents', () => {
  const input = `val text = "/* keep */" // remove
val slash = '/' // remove`;
  const expected = `val text = "/* keep */"\x20
val slash = '/'\x20`;

  assert.equal(stripComments(input, 'scala'), expected);
});

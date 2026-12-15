import assert from 'node:assert/strict';
import test from 'node:test';
import { stripComments } from '../src/comment-stripper.js';

const cases = [
  ['single hash with embedded double quotes', ['let value = #"a "quoted" value // keep /* keep too */"#']],
  ['single line that starts with two content quotes', ['let value = ##"""prefix // keep"##']],
  ['single line with one quote as the whole value', ['let value = #"""#']],
  ['two hashes with a shorter delimiter inside', ['let value = ##"before "# // keep /* keep */"##']],
  ['multiline body and shorter delimiter', [
    'let value = ##"""',
    'A shorter """# // keep',
    'and /* keep too */',
    '"""##',
  ]],
  ['delimiter after an extended escape', [String.raw`let value = #"a \#"# // keep /* keep */ end"#`]],
  ['nested raw strings in an interpolation', [
    String.raw`let value = #"see \#(format(#"x // keep"#)) // keep outer"#`,
  ]],
  ['a bare backslash before a closing quote', [String.raw`let value = #"ends with a backslash\"#`]],
];

for (const [name, lines] of cases) {
  test(`Swift raw string: ${name}`, () => {
    const literal = lines.join('\n');
    const source = [literal + ' // remove', 'print(value) /* remove */'].join('\n');
    assert.equal(stripComments(source, 'swift'), [literal + ' ', 'print(value) '].join('\n'));
  });
}

test('Swift raw string: keep an unterminated multiline literal intact', () => {
  const source = 'let value = ##"""\nshorter """# // keep\n/* keep too */\n';
  assert.equal(stripComments(source, 'swift'), source);
});

test('Swift raw string: leave ordinary strings and compiler directives alone', () => {
  const source = '#if DEBUG // remove\nlet value = "https://example.test" // remove\n#endif';
  assert.equal(stripComments(source, 'swift'), '#if DEBUG \nlet value = "https://example.test" \n#endif');
});

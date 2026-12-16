import assert from 'node:assert/strict';
import test from 'node:test';
import { stripComments } from '../src/comment-stripper.js';

for (const language of ['javascript', 'typescript']) {
  test(`${language} strips comments only in template expressions and surrounding code`, () => {
    const source = 'const label = `// keep ${getLabel(/* remove */)} /* keep */ ${items.length // remove\n}`; // remove';
    const expected = 'const label = `// keep ${getLabel()} /* keep */ ${items.length \n}`; ';
    assert.equal(stripComments(source, language), expected);
  });

  test(`${language} handles escaped backticks, dollars and backslashes`, () => {
    const source = 'tag`\\` \\${x /* keep */} \\\\${x /* remove */} // keep`';
    const expected = 'tag`\\` \\${x /* keep */} \\\\${x } // keep`';
    assert.equal(stripComments(source, language), expected);
  });

  test(`${language} balances nested templates, object literals and quoted braces`, () => {
    const source = '`${fn({ x: `// inner ${f("} /* keep */" /* } ` */)}`, y: \'{\' }) /* outer */} // keep`';
    const expected = '`${fn({ x: `// inner ${f("} /* keep */" )}`, y: \'{\' }) } // keep`';
    assert.equal(stripComments(source, language), expected);
  });

  test(`${language} distinguishes regex literals from division across comments`, () => {
    const source = '`${/* before */ /[}/*`]/.test(x) ? total /* a */ / 2 : 0 /* end */} // keep`';
    const expected = '`${ /[}/*`]/.test(x) ? total  / 2 : 0 } // keep`';
    assert.equal(stripComments(source, language), expected);
  });

  test(`${language} preserves line breaks and ignores delimiters inside comments`, () => {
    const source = '`${a /*\r\n} /*\r*/ + b // } `\r+ c // }\u2028+ d} /* keep */`';
    assert.equal(stripComments(source, language), '`${a \r\n\r + b \r+ c \u2028+ d} /* keep */`');
  });

  test(`${language} keeps a regex operand after division inside an expression`, () => {
    const source = '`${x / /* remove */ /[}/*`]/.test(y)} ${{} / 2 /* remove */} // keep`';
    assert.equal(stripComments(source, language), '`${x /  /[}/*`]/.test(y)} ${{} / 2 } // keep`');
  });

  test(`${language} avoids joining tokens when stripping adjacent block comments`, () => {
    const source = '`${(() => { return/* a *//* b */1 +/* c */+2 })()}`';
    assert.equal(stripComments(source, language), '`${(() => { return 1 + +2 })()}`');
  });

  test(`${language} leaves incomplete templates intact from the opening backtick`, () => {
    for (const literal of [
      '`${x /* keep */} no closing backtick',
      '`${x /* keep */ + `nested ${y}`',
      '`${x /* keep */ + "unfinished}`',
      '`${x /* keep */ + /[abc\n}`',
      '`${x /* unfinished }`',
    ]) {
      assert.equal(stripComments('// remove\n' + literal, language), '\n' + literal);
    }
  });
}

test('Go backticks still preserve all text', () => {
  const literal = '`${x /* keep */} // keep`';
  assert.equal(stripComments(literal + ' // remove', 'go'), literal + ' ');
});

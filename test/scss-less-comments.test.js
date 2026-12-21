import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';
import { detectLanguageByFilename } from '../src/languages.js';

test('scss: protocol-relative URLs inside interpolation cannot hide later comments', () => {
  const source = 'a { content: "#{url(//cdn.test/x)}"; } ';
  assert.equal(stripComments(source + '// drop', 'scss'), source);
});

test('scss: interpolation comments cannot terminate a custom property', () => {
  const text = 'a { --x: #{1 // } ;\n + 2} // keep; color:red; } ';
  assert.equal(stripComments(text + '// remove', 'scss'), text.replace('// } ;', ''));
  const marker = 'a { --x: #{1 // /*\n + 2}; color: red; } b { color: blue; } ';
  assert.equal(stripComments(marker + '// remove', 'scss'), marker.replace('// /*', ''));
});

test('scss: strip expression comments inside custom properties but keep quoted text', () => {
  const input = 'a { --x: #{1 /* } ;\r\n */ + 2} #{"/*keep*/"} #{url(//cdn/x)} // keep; }';
  assert.equal(stripComments(input, 'scss'), input.replace('/* } ;\r\n */', '\r\n'));
  const nested = 'a { --x: #{url(asset($x, /* remove */ "//keep", url(//cdn/x)))}; }';
  assert.equal(stripComments(nested, 'scss'), nested.replace('/* remove */', ''));
});

test('scss: Dart Sass requires two literal hyphens to begin a custom property', () => {
  const rule = 'a { \\2d \\2d foo: a // drop\n; color:red; }';
  assert.equal(stripComments(rule, 'scss'), rule.replace('// drop', ''));
});

test('scss: slashes inside interpolation do not imply an incomplete literal URL', () => {
  const text = 'a { background: url(#{"//cdn"} + "/x"); } ';
  assert.equal(stripComments(text + '// remove', 'scss'), text);
});

test('scss: strip expression comments inside URLs but keep literal slashes', () => {
  const rule = 'a { background: url(#{1 /* remove */ + 2}//icon.svg); } ';
  assert.equal(stripComments(rule + '// drop', 'scss'), rule.replace('/* remove */', ''));
});

test('scss: a variable used as a URL argument can have a comment', () => {
  const rule = '$asset: "image.png"; a{background:url($asset/*remove*/)}';
  assert.equal(stripComments(rule, 'scss'), rule.replace('/*remove*/', ''));
  const nested = 'a { --x: #{url($asset/*remove*/)}; }';
  assert.equal(stripComments(nested, 'scss'), nested.replace('/*remove*/', ''));
});

test('scss: a spaced URL expression leaves following comments and strings to the scanner', () => {
  const rule = 'a { background: url($base + "/x"); ';
  const continued = 'content: "one\\\n//two"; } ';
  assert.equal(stripComments(rule + '/* comment\n */color:red; }', 'scss'), rule + '\ncolor:red; }');
  assert.equal(stripComments(rule + continued + '// drop', 'scss'), rule + continued);
});

test('less: mixins named url can take arguments after a comment', () => {
  for (const name of ['.url', '#url']) {
    const input = name + '(// remove\n red); background: url(//cdn.test/img);';
    assert.equal(stripComments(input, 'less'), input.replace('// remove', ''));
  }
});

test('a literal backtick in an unquoted URL cannot hide the rest of the rule', () => {
  for (const text of ['a { background: url(`a//b); color:red; } ', 'a{background:url(`a//b);content:"`//keep";} ']) {
    for (const lang of ['scss', 'less']) assert.equal(stripComments(text + '// drop', lang), text);
  }
});

test('less: a URL argument in backticks cannot close the URL early', () => {
  for (const expression of ['`"a)//b"`', '`f(x)//keep\n`']) {
    const text = 'a { background: url(' + expression + '); color:red; } ';
    assert.equal(stripComments(text + '// drop', 'less'), text);
  }
});

for (const language of ['scss', 'less']) {
  test(`${language}: strips comments in media conditions`, () => {
    const input = '@media screen and (min-width:// remove\n 600px) { a { color: red; } }';
    assert.equal(stripComments(input, language), input.replace('// remove', ''));
  });

  test(`${language}: an apostrophe in a URL cannot hide a block comment`, () => {
    const input = "a { --x: https://host/o'brien /* drop */ 'text'; }";
    assert.equal(stripComments(input, language), input.replace('/* drop */', ''));
  });

  test(`${language}: a space terminating a hex escape belongs to the URL`, () => {
    const rule = 'a { background: url(\\61 b.png); color:red; } ';
    assert.equal(stripComments(rule + '// drop', language), rule);
  });

  test(`${language}: an apostrophe in a URL does not extend the custom property`, () => {
    const rule = "a { --cdn: https://example.test/o'brien; } ";
    assert.equal(stripComments(rule + '// drop', language), rule);
  });

  test(`${language}: a URL in brackets stops before the enclosing bracket`, () => {
    const text = 'a { --x: [https://example.test]; --y: [https://[::1]/img]; color:red; ';
    assert.equal(stripComments(text + '// remove\n} // drop', language), text + '\n} ');
  });

  test(`${language}: apostrophes in a bare URL do not open a string`, () => {
    const declaration = (language === 'scss' ? '$cdn' : '@cdn') + ": https://example.test/o'brien/a//b; ";
    const rule = '.a { --x: a // b; color:red; }';
    assert.equal(stripComments(declaration + rule + ' // drop', language), declaration + rule + ' ');
    assert.equal(stripComments(declaration + '// drop\n' + rule, language), declaration + '\n' + rule);
  });

  test(`${language}: an escaped hash or at-sign next to a rule does not start interpolation`, () => {
    for (const selector of ['.foo\\#', '.foo\\@']) {
      const rule = selector + '{--x:a // b;color:red;} ';
      assert.equal(stripComments(rule + '// drop', language), rule);
    }
  });

  test(`${language}: balanced parentheses belong to a bare URL`, () => {
    const declaration = (language === 'scss' ? '$cdn' : '@cdn') + ': https://example.test/a(b)//c; ';
    assert.equal(stripComments(declaration + '// drop', language), declaration);
  });

  test(`${language}: strips line comments and keeps line breaks`, () => {
    const source = '// header\n$color: red; // trailing\r\n.a { color: $color; }';
    assert.equal(stripComments(source, language), '\n$color: red; \r\n.a { color: $color; }');
  });

  test(`${language}: keeps unquoted https and protocol-relative url() values`, () => {
    const source = [
      '.a { background: url(https://example.test/a.png); } // drop',
      '.b { background: URL( //cdn.example.test/icon.svg ); } // drop',
      '.c { background: url(a\\)//b.png); }',
    ].join('\n');
    const expected = [
      '.a { background: url(https://example.test/a.png); } ',
      '.b { background: URL( //cdn.example.test/icon.svg ); } ',
      '.c { background: url(a\\)//b.png); }',
    ].join('\n');
    assert.equal(stripComments(source, language), expected);
  });

  test(`${language}: keeps bare URL values but still strips the trailing comment`, () => {
    const source = 'a { --endpoint: https://example.org/logo.svg; $cdn:ftp://files.example.test/x; } //post\nb { color: red; } // drop';
    const expected = 'a { --endpoint: https://example.org/logo.svg; $cdn:ftp://files.example.test/x; } \nb { color: red; } ';
    assert.equal(stripComments(source, language), expected);
  });

  test(`${language}: keeps a url() whose value sits on its own line`, () => {
    const source = 'a {\n  background: url(\n    //cdn.example.test/x.png\n  ); // drop\n}';
    const expected = 'a {\n  background: url(\n    //cdn.example.test/x.png\n  ); \n}';
    assert.equal(stripComments(source, language), expected);
  });

  test(`${language}: strips comments after selectors, variable colons and spaced URL arguments`, () => {
    // Both Dart Sass and Less accept url(x y) and omit its trailing comment.
    const source = 'a:hover//c\n$x://c\n.a { b: url(x y); } // drop';
    const expected = 'a:hover\n$x:\n.a { b: url(x y); } ';
    assert.equal(stripComments(source, language), expected);
  });

  test(`${language}: keeps path parameters in a bare URL`, () => {
    for (const parameter of ['v=1', 'flag']) {
      const text = (language === 'scss' ? '$cdn' : '@cdn') + ': https://example.test/a;' + parameter + '//b; color:red; ';
      assert.equal(stripComments(text + '// drop', language), text);
    }
  });

  test(`${language}: braces inside comments cannot start interpolation`, () => {
    assert.equal(stripComments('.a{.b{/* #{ */}--x:a // b;color:red;}', language), '.a{.b{}--x:a // b;color:red;}');
  });

  test(`${language}: keeps custom property values as written`, () => {
    const source = ':root {\n  --divider: a // b;\n  --map: { x: 1 // y };\n  --last: c // d\n} // drop';
    const expected = ':root {\n  --divider: a // b;\n  --map: { x: 1 // y };\n  --last: c // d\n} ';
    assert.equal(stripComments(source, language), expected);
  });

  test(`${language}: still removes block comments inside and before custom properties`, () => {
    const source = '.a {\n  // note\n  /* lead */ --x: red /* gone; */ // kept;\n  --y: "/* q; */"; /*b*/color: blue;\n} // tail';
    const expected = '.a {\n  \n   --x: red  // kept;\n  --y: "/* q; */"; color: blue;\n} ';
    assert.equal(stripComments(source, language), expected);
  });

  test(`${language}: a property or variable colon before // is not a URL scheme`, () => {
    const source = '.a {\n  color:// remove\n  red;\n  background-image:// remove\n  none;\n}\n@x:// remove\nred;\nx:// note';
    const expected = '.a {\n  color:\n  red;\n  background-image:\n  none;\n}\n@x:\nred;\nx:';
    assert.equal(stripComments(source, language), expected);
  });

  test(`${language}: keeps Unicode, escaped and long custom property names`, () => {
    const long = `--${'a'.repeat(240)}`;
    const source = `a { --café: a // b; --a\\:b: c // d; ${long}: e // f; color: red; } // drop`;
    const expected = `a { --café: a // b; --a\\:b: c // d; ${long}: e // f; color: red; } `;
    assert.equal(stripComments(source, language), expected);
  });

  test(`${language}: comments next to a declaration name do not change how it is read`, () => {
    const source = 'a { --x /* note */: a // b; color: red; }\nb { /* note */ color:// remove\nred; $u: /* c */ https://example.test/x; } // drop';
    const expected = 'a { --x : a // b; color: red; }\nb {  color:\nred; $u:  https://example.test/x; } ';
    assert.equal(stripComments(source, language), expected);
  });

  test(`${language}: a brace inside an unquoted url() does not close the rule`, () => {
    const source = 'a{background:url(https://example.test/});--x:a // b;} //drop\n--w:hover{} //drop';
    assert.equal(stripComments(source, language), 'a{background:url(https://example.test/});--x:a // b;} \n--w:hover{} ');
  });

  test(`${language}: real declarations inside @media nested in a rule are kept`, () => {
    const source = '@media print { .a { --x: a // b; @media (x) { --y: c // d; } } } // remove\n@layer x { --w:hover { color:red; // kept\n } }';
    const expected = '@media print { .a { --x: a // b; @media (x) { --y: c // d; } } } \n@layer x { --w:hover { color:red; // kept\n } }';
    assert.equal(stripComments(source, language), expected);
  });

  test(`${language}: a quoted brace inside an interpolation in url() is not the end`, () => {
    const source = 'a{background:url(#{f("}")}//icon.svg); color:red;} // drop';
    assert.equal(stripComments(source, language), 'a{background:url(#{f("}")}//icon.svg); color:red;} ');
  });

  test(`${language}: many top-level -- selectors each lose their comment`, () => {
    const rule = '--widget:hover { color: red; } //drop\n';
    assert.equal(stripComments(rule.repeat(50), language), '--widget:hover { color: red; } \n'.repeat(50));
  });

  test(`${language}: url() with an escaped name is kept`, () => {
    for (const name of ['u\\72l', '\\75rl', 'u\\000072l', 'ur\\6c ', 'U\\52L']) {
      const kept = `a { background: ${name}(//cdn.example.test/a.png); color:red; } `;
      assert.equal(stripComments(kept + '// drop', language), kept);
    }
    assert.equal(stripComments('a { b: \\72 x; } // drop', language), 'a { b: \\72 x; } ');
  });

  test(`${language}: an escaped quote outside a string is text`, () => {
    const kept = '.foo\\" { content: "//keep"; } ';
    assert.equal(stripComments(kept + '// drop', language), kept);
  });

  test(`${language}: a top-level selector starting with -- is not a custom property`, () => {
    const source = '--widget:hover { color: red; } // remove\n.b { --x: a // b; color: blue; } // remove';
    assert.equal(stripComments(source, language), '--widget:hover { color: red; } \n.b { --x: a // b; color: blue; } ');
    const braces = '.a[title="}"] { --x: a // b; } // remove\n.\\{ { --y: c // d; } // remove\n--w:hover { } // remove';
    assert.equal(stripComments(braces, language), '.a[title="}"] { --x: a // b; } \n.\\{ { --y: c // d; } \n--w:hover { } ');
  });

  test(`${language}: a custom property right after a nested rule is still a declaration`, () => {
    const source = '.a{.b{}--x:a // b;color:red;} // drop';
    assert.equal(stripComments(source, language), '.a{.b{}--x:a // b;color:red;} ');
  });

  test(`${language}: a block comment right after a bare URL is removed`, () => {
    assert.equal(stripComments('a { $cdn: https://example.test/x/*remove*/; }', language), 'a { $cdn: https://example.test/x; }');
  });

  test(`${language}: keeps bare URLs with commas or long leading space`, () => {
    const comma = '$cdn: https://example.test/a,b//c; a { color: red; } // drop';
    assert.equal(stripComments(comma, language), '$cdn: https://example.test/a,b//c; a { color: red; } ');
    const spaced = `$cdn:${' '.repeat(250)}https://example.test/x//y; // drop\na {${' '.repeat(250)}color:// drop\nred; }`;
    assert.equal(stripComments(spaced, language), `$cdn:${' '.repeat(250)}https://example.test/x//y; \na {${' '.repeat(250)}color:\nred; }`);
  });

  test(`${language}: a -- name with braces inside a rule stays a custom property`, () => {
    // Sass parses any `--` name inside a rule as a custom property and keeps `//` in its value.
    const source = '.parent { --widget:hover { color:red; // kept\n } } // drop';
    assert.equal(stripComments(source, language), '.parent { --widget:hover { color:red; // kept\n } } ');
  });

  test(`${language}: keeps a whole bare URL with repeated slashes`, () => {
    const source = 'a { $cdn: https://example.test/a//b; color: red; } // drop';
    assert.equal(stripComments(source, language), 'a { $cdn: https://example.test/a//b; color: red; } ');
  });

  test(`${language}: keeps a custom property whose name has a hex escape`, () => {
    const source = 'a { --\\66 oo: a // b; color: red; } // drop';
    assert.equal(stripComments(source, language), 'a { --\\66 oo: a // b; color: red; } ');
  });

  test(`${language}: an unquoted url() with a bracket ends a custom property normally`, () => {
    const source = 'a { --image: url(https://example.test/a[b); } // drop\nb {} // drop';
    assert.equal(stripComments(source, language), 'a { --image: url(https://example.test/a[b); } \nb {} ');
  });

  test(`${language}: a quoted custom property value can continue on the next line`, () => {
    const source = 'a { --x: "one \\\n// two"; color: red; } // drop';
    assert.equal(stripComments(source, language), 'a { --x: "one \\\n// two"; color: red; } ');
    const crlf = 'a { --x: "one \\\r\n// two"; color: red; } // drop';
    assert.equal(stripComments(crlf, language), 'a { --x: "one \\\r\n// two"; color: red; } ');
  });

  test(`${language}: a selector with -- after interpolation is not a custom property`, () => {
    const source = '.b#{$m}--mod:hover { c: d; } // c\n.e {} // f';
    assert.equal(stripComments(source, language), '.b#{$m}--mod:hover { c: d; } \n.e {} ');
  });

  test(`${language}: an apostrophe in a custom property value does not hide later comments`, () => {
    const source = 'a { --x: 1 // it\'s\n}\nb {} // c';
    assert.equal(stripComments(source, language), 'a { --x: 1 // it\'s\n}\nb {} ');
  });

  test(`${language}: keeps comment markers inside quoted strings and quoted urls`, () => {
    const source = '.a { content: "// keep /* keep */"; background: url("//cdn.example.test/x.png"); } // drop\n@import \'//cdn.example.test/base\';';
    const expected = '.a { content: "// keep /* keep */"; background: url("//cdn.example.test/x.png"); } \n@import \'//cdn.example.test/base\';';
    assert.equal(stripComments(source, language), expected);
  });

  test(`${language}: removes block comments as before`, () => {
    assert.equal(stripComments('.a { /* one\ntwo */ color: red; }', language), '.a { \n color: red; }');
  });

  test(`${language}: keeps the rest of the line when url() is not closed`, () => {
    const source = '.a { background: url(//cdn.example.test/x.png // not closed\n}';
    assert.equal(stripComments(source, language), source);
  });
}

test('less: keeps inline JavaScript in backticks', () => {
  assert.equal(stripComments('@v: `1 // 2`; // drop', 'less'), '@v: `1 // 2`; ');
});

test('scss: keeps a custom property with an interpolated name', () => {
  const source = 'a { --#{$name}: a // b; --x-#{$i}: c // d; color: red; } // drop';
  assert.equal(stripComments(source, 'scss'), 'a { --#{$name}: a // b; --x-#{$i}: c // d; color: red; } ');
});

test('scss: keeps a url() with an interpolated function call', () => {
  const source = '.a { background: url(#{asset-path($name)}//icon.svg); color: red; } // drop';
  assert.equal(stripComments(source, 'scss'), '.a { background: url(#{asset-path($name)}//icon.svg); color: red; } ');
});

test('less: keeps a url() with interpolation', () => {
  const source = '.a { background: url(@{base}//icon.svg); color: red; } // drop';
  assert.equal(stripComments(source, 'less'), '.a { background: url(@{base}//icon.svg); color: red; } ');
});

test('less: keeps a custom property with an interpolated name', () => {
  const source = 'a { --@{name}: a // b; --x-@{i}: c // d; color: red; } // drop';
  assert.equal(stripComments(source, 'less'), 'a { --@{name}: a // b; --x-@{i}: c // d; color: red; } ');
});

// Compiler output differs here: Dart Sass reads `--widget:hover {` directly inside a
// top-level @media or @supports as a nested rule and drops the comment, while Less reads it
// as a custom property and keeps `// remove` in the CSS. @layer, @scope and @document keep it
// in both.
test('scss: a -- selector directly inside a top-level @media or @supports is a selector', () => {
  const source = '@media screen { --widget:hover { color:red; // remove\n } }\n@supports (color:red) { --w:hover { color:red; // remove\n } }';
  assert.equal(stripComments(source, 'scss'), '@media screen { --widget:hover { color:red; \n } }\n@supports (color:red) { --w:hover { color:red; \n } }');
});

test('scss: nested @media and @supports with no enclosing rule hold rules', () => {
  const source = '@media screen { @supports (display:grid) { --widget:hover { color:red; // remove\n } } }';
  assert.equal(stripComments(source, 'scss'), '@media screen { @supports (display:grid) { --widget:hover { color:red; \n } } }');
});

test('less: nested @media and @supports keep a -- name as a custom property', () => {
  const kept = '@media screen { @supports (display:grid) { --widget:hover { color:red; // kept\n } } } ';
  assert.equal(stripComments(kept + '// drop', 'less'), kept);
});

test('less: a -- name directly inside a top-level @media is a custom property', () => {
  const source = '@media screen { --widget:hover { color:red; // kept\n } }\n@supports (color:red) { --w:hover { color:red; // kept\n } } // drop';
  assert.equal(stripComments(source, 'less'), '@media screen { --widget:hover { color:red; // kept\n } }\n@supports (color:red) { --w:hover { color:red; // kept\n } } ');
});

test('scss: keeps a bare URL with interpolation', () => {
  const source = 'a { $u: https://#{$host}/a//b; color: red; } // drop';
  assert.equal(stripComments(source, 'scss'), 'a { $u: https://#{$host}/a//b; color: red; } ');
});

test('less: keeps a bare URL with interpolation', () => {
  const source = 'a { @u: https://@{host}/a//b; color: red; } // drop';
  assert.equal(stripComments(source, 'less'), 'a { @u: https://@{host}/a//b; color: red; } ');
});

test('scss: a string may nest the same quote inside interpolation', () => {
  for (const q of ['"', "'"]) {
    const kept = `.a { content: ${q}#{${q}//keep${q}}${q}; --x: ${q}#{${q};${q}}${q} // b; color: red; } `;
    assert.equal(stripComments(kept + '// drop', 'scss'), kept);
  }
});

test('scss: map keys before // are not URL schemes', () => {
  assert.equal(stripComments('$map: (https:// remove\n red);', 'scss'), '$map: (https:\n red);');
  assert.equal(stripComments('$map: (https://note\n red);', 'scss'), '$map: (https:\n red);');
  assert.equal(stripComments('$map: (https://note, more\n red);', 'scss'), '$map: (https:\n red);');
  for (const end of [',', ';', ')', ');']) {
    assert.equal(stripComments('$map: (primary://note' + end + '\n red);', 'scss'), '$map: (primary:\n red);');
  }
  const urls = '$urls: (https://a,\n https://b\n);';
  assert.equal(stripComments(urls, 'scss'), urls);
  for (const multiple of [
    '$items: (https://a, https://b,\n 42);',
    '$items: (https://a, 42,\n 43);',
    '$items: (s3://bucket, 42,\n 43);',
    '$items: (custom://host, 42,\n 43);',
  ]) {
    assert.equal(stripComments(multiple, 'scss'), multiple);
  }
  for (const address of ['cdn.test/a', 'localhost']) {
    const mixed = '$items: (https://' + address + ',\n 42);';
    assert.equal(stripComments(mixed, 'scss'), mixed);
  }
  const color = '$map: (primary://note);\n rgb(1,2,3));';
  assert.equal(stripComments(color, 'scss'), color.replace('//note);', ''));
  const source = '$theme: (primary:// remove\n red, secondary://remove\n blue);';
  assert.equal(stripComments(source, 'scss'), '$theme: (primary:\n red, secondary:\n blue);');
});

test('scss: a list separator outside a map can introduce another bare URL', () => {
  for (const list of ['$urls: https://a, https://b; ', '$urls: (https://a, https://b); ', '$urls: (s3://bucket/a, https://example.test/b); ']) {
    assert.equal(stripComments(list + '// drop', 'scss'), list);
  }
});

test('scss: a following statement cannot change a completed web URL list', () => {
  for (const next of ['.foo {}', '.a, .b { color: red; }', '@include theme(red);', '@include theme(rgb(1,2,3));', '$x: fn(1, 2);']) {
    for (const url of ['https://cdn.test/a', 's3://bucket', 'custom://host']) {
      const text = '$urls: (' + url + ');\n' + next;
      assert.equal(stripComments(text, 'scss'), text);
    }
  }
});

test('less: a media condition after interpolation can contain a comment', () => {
  const source = '@media @{type} and (min-width:// remove\n 600px) {}';
  assert.equal(stripComments(source, 'less'), source.replace('// remove', ''));
});

test('less: a custom property value skips backtick JavaScript', () => {
  const kept = 'a { --x: `1; 2 }` a // b; color: red; } ';
  assert.equal(stripComments(kept + '// drop', 'less'), kept);
});

test('scss: keeps url() with a nested function and quoted argument', () => {
  const kept = 'a { background: url(asset("a)//b")); color:red; } ';
  assert.equal(stripComments(kept + '// drop', 'scss'), kept);
});

test('scss: a brace in a line comment cannot terminate a string interpolation', () => {
  const kept = 'a { content: "#{1 // }\n + f("//keep")}"; } ';
  assert.equal(stripComments(kept + '// drop', 'scss'), kept);
});

test('scss: nested expressions in url() can contain comments and strings', () => {
  const input = 'a { background: url(asset($x, /* remove */ "//keep")); } // drop';
  assert.equal(stripComments(input, 'scss'), 'a { background: url(asset($x,  "//keep")); } ');
  const literal = 'a { background: url(https://example.test/*literal*/b.png); } ';
  assert.equal(stripComments(literal + '// drop', 'scss'), literal);
});

test('scss: deeply nested interpolation in a string does not overflow', () => {
  const deep = 'a { content: ' + '"#{'.repeat(8000) + '1' + '}"'.repeat(8000) + '; }';
  assert.equal(stripComments(deep + ' // drop', 'scss'), deep + ' ');
});

test('scss: spaces between nested url() arguments are part of the url', () => {
  const kept = 'a { background: url(asset($x, $y)); color: red; } ';
  assert.equal(stripComments(kept + '// drop', 'scss'), kept);
});

test('scss: an interpolated @media prelude is still @media', () => {
  const source = '@media #{$bp} { --widget:hover { color:red; // drop\n } }\n@media #{"}"} { --w:hover { color:red; // drop\n } }';
  assert.equal(stripComments(source, 'scss'), '@media #{$bp} { --widget:hover { color:red; \n } }\n@media #{"}"} { --w:hover { color:red; \n } }');
});

test('less: braces inside backtick JavaScript do not change the rule', () => {
  const source = 'a { @v: `/* } */ 5`; --x: a // b; } // drop';
  assert.equal(stripComments(source, 'less'), 'a { @v: `/* } */ 5`; --x: a // b; } ');
});

test('plain CSS keeps // because CSS has no line comments', () => {
  const source = '.a { background: url(//cdn.example.test/x.png); } // not a CSS comment\n/* drop */';
  assert.equal(stripComments(source, 'css'), '.a { background: url(//cdn.example.test/x.png); } // not a CSS comment\n');
});

test('.scss and .less files get their own profiles and .css keeps CSS', () => {
  assert.equal(detectLanguageByFilename('styles/theme.scss'), 'scss');
  assert.equal(detectLanguageByFilename('styles/theme.LESS'), 'less');
  assert.equal(detectLanguageByFilename('styles/site.css'), 'css');
});

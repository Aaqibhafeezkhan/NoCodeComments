import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

const cases=[
['javascript',`const url = "https://example.com//keep"; // remove\nconst rx = /https?:\\/\\//; /* remove */\nconsole.log("/* keep */");`,`const url = "https://example.com//keep"; \nconst rx = /https?:\\/\\//; \nconsole.log("/* keep */");`],
['python',`value = "# keep" # remove\nprint("https://example.com/#keep")`,`value = "# keep" \nprint("https://example.com/#keep")`],
['sql',`SELECT '-- keep' AS x -- remove\n/* remove */ SELECT 1;`,`SELECT '-- keep' AS x \n SELECT 1;`],
['html',`<div title="<!-- keep -->"><!-- remove -->ok</div>`,`<div title="<!-- keep -->">ok</div>`],
['css',`.x{content:"/* keep */";/* remove */color:red}`,`.x{content:"/* keep */";color:red}`],
['scss',`.x{background:url(//cdn.example.test/a.png);content:"// keep"} // remove`,`.x{background:url(//cdn.example.test/a.png);content:"// keep"} `],
['less',`.x{background:url(https://example.test/a.png)} // remove\n/* remove */@w:1px;`,`.x{background:url(https://example.test/a.png)} \n@w:1px;`],
['shell',`echo "# keep" # remove\necho "https://x/#keep"`,`echo "# keep" \necho "https://x/#keep"`],
['lua',`local x="--keep" -- remove\n--[[ remove\nline ]]local y=1`,`local x="--keep" \n\nlocal y=1`],
['haskell',`x = "-- keep" -- remove\n{- remove -}\ny=1`,`x = "-- keep" \n\ny=1`],
['julia',`x="# keep" # remove\n#= remove =#\ny=1`,`x="# keep" \n\ny=1`],
['pascal',`x := '{ keep }'; { remove } y := 1;`,`x := '{ keep }';  y := 1;`],
['csharp',`var x = "https://x//y"; // remove`,`var x = "https://x//y"; `],
['yaml',`url: "https://x/#keep" # remove`,`url: "https://x/#keep" `]
];
for(const [language,input,expected] of cases)test(`${language} strips comments safely`,()=>assert.equal(stripComments(input,language),expected));
test('preserves multiline layout inside removed blocks',()=>assert.equal(stripComments('a=1;/* one\n two */\nb=2;','javascript'),'a=1;\n\nb=2;'));
test('does not strip comment markers inside unknown-language strings',()=>assert.equal(stripComments('text "http://keep" // remove','generic'),'text "http://keep" '));
test('does not alter code when no comments exist',()=>{const code='const value = "https://example.com//keep";';assert.equal(stripComments(code,'javascript'),code);});

test('javascript preserves regex after control-flow parentheses', () => {
  const code = 'if (ready) /https?:\\/\\//.test(url); // remove\nnext();';
  const expected = 'if (ready) /https?:\\/\\//.test(url); \nnext();';

  assert.equal(stripComments(code, 'javascript'), expected);
});

test('javascript preserves regex after return keyword', () => {
  const code = 'function test() { return /https?:\\/\\//.test(url); // remove\n}';
  const expected = 'function test() { return /https?:\\/\\//.test(url); \n}';

  assert.equal(stripComments(code, 'javascript'), expected);
});

test('javascript removes comments after postfix division expressions', () => {
  const code = 'const result = value++ / 2; // remove\nnext();';
  const expected = 'const result = value++ / 2; \nnext();';

  assert.equal(stripComments(code, 'javascript'), expected);
});

test('javascript handles postfix decrement before division', () => {
  const code = 'const result = value-- / 2; // remove\nnext();';
  const expected = 'const result = value-- / 2; \nnext();';

  assert.equal(stripComments(code, 'javascript'), expected);
});

test('javascript handles division after grouped expressions', () => {
  const code = 'const result = (value + 2) / 3; // remove\nnext();';
  const expected = 'const result = (value + 2) / 3; \nnext();';

  assert.equal(stripComments(code, 'javascript'), expected);
});

test('javascript handles division after function calls', () => {
  const code = 'const result = getValue() / 2; // remove\nnext();';
  const expected = 'const result = getValue() / 2; \nnext();';

  assert.equal(stripComments(code, 'javascript'), expected);
});

test('javascript preserves regex inside a block after control flow', () => {
  const code = 'if (ready) { /https?:\\/\\//.test(url); // remove\n}';
  const expected = 'if (ready) { /https?:\\/\\//.test(url); \n}';

  assert.equal(stripComments(code, 'javascript'), expected);
});

test('javascript treats object if method calls as division', () => {
  const code = 'const result = obj.if(ready) / 2; // remove\nnext();';
  const expected = 'const result = obj.if(ready) / 2; \nnext();';

  assert.equal(stripComments(code, 'javascript'), expected);
});

test('javascript treats optional chaining if calls as division', () => {
  const code = 'const result = obj?.if(ready) / 2; // remove\nnext();';
  const expected = 'const result = obj?.if(ready) / 2; \nnext();';

  assert.equal(stripComments(code, 'javascript'), expected);
});

test('javascript treats return member access as division', () => {
  const code = 'const result = obj.return / 2; // remove\nnext();';
  const expected = 'const result = obj.return / 2; \nnext();';

  assert.equal(stripComments(code, 'javascript'), expected);
});

test('javascript treats optional return member access as division', () => {
  const code = 'const result = obj?.return / 2; // remove\nnext();';
  const expected = 'const result = obj?.return / 2; \nnext();';

  assert.equal(stripComments(code, 'javascript'), expected);
});

test('php keeps comment markers inside a heredoc body', () => {
  const code = [
    '<?php',
    '// remove',
    '$sql = <<<SQL',
    '  # keep this line',
    '  // keep this too',
    '  /* keep this block */',
    '  SQL;',
    '$x = 1; // remove',
  ].join('\n');
  const expected = [
    '<?php',
    '',
    '$sql = <<<SQL',
    '  # keep this line',
    '  // keep this too',
    '  /* keep this block */',
    '  SQL;',
    '$x = 1; ',
  ].join('\n');

  assert.equal(stripComments(code, 'php'), expected);
});

test('php keeps a nowdoc body and an indented closing identifier', () => {
  const code = "$t = <<<'EOT'\n  a // b\n    EOT;\n$y = 2; # remove";
  const expected = "$t = <<<'EOT'\n  a // b\n    EOT;\n$y = 2; ";

  assert.equal(stripComments(code, 'php'), expected);
});

test('php keeps a heredoc body whose label is quoted', () => {
  const code = '$t = <<<"EOT"\n<?php /* keep */ ?>\nEOT;\n';
  const expected = '$t = <<<"EOT"\n<?php /* keep */ ?>\nEOT;\n';

  assert.equal(stripComments(code, 'php'), expected);
});

test('php keeps a heredoc body whose interpolated expression contains the closing label', () => {
  const code = [
    '$t = <<<EOT',
    "{$values['",
    'EOT;',
    '// keep',
    "']}",
    'EOT;',
    '// remove',
  ].join('\n');
  const expected = [
    '$t = <<<EOT',
    "{$values['",
    'EOT;',
    '// keep',
    "']}",
    'EOT;',
    '',
  ].join('\n');

  assert.equal(stripComments(code, 'php'), expected);
});

test('php keeps a nowdoc body whose text matches the closing label', () => {
  const code = ["$t = <<<'EOT'", 'EOT', 'keep', 'EOT;', '# remove'].join('\n');
  const expected = ["$t = <<<'EOT'", 'EOT', 'keep', 'EOT;', ''].join('\n');

  assert.equal(stripComments(code, 'php'), expected);
});

test('php keeps a nested heredoc body inside an interpolation', () => {
  const code = [
    '$t = <<<OUTER',
    '{$values[<<<INNER',
    '}',
    'OUTER;',
    '// keep',
    'INNER',
    ']}',
    'OUTER;',
    '// remove',
  ].join('\n');
  const expected = [
    '$t = <<<OUTER',
    '{$values[<<<INNER',
    '}',
    'OUTER;',
    '// keep',
    'INNER',
    ']}',
    'OUTER;',
    '',
  ].join('\n');

  assert.equal(stripComments(code, 'php'), expected);
});

test('php reads a literal nested heredoc opener as heredoc text', () => {
  const code = [
    '$t = <<<OUTER',
    '<<<INNER',
    '// keep',
    'OUTER;',
    '// remove',
  ].join('\n');
  const expected = [
    '$t = <<<OUTER',
    '<<<INNER',
    '// keep',
    'OUTER;',
    '',
  ].join('\n');

  assert.equal(stripComments(code, 'php'), expected);
});

test('php keeps a backtick command inside an interpolation', () => {
  const code = [
    '$t = <<<OUTER',
    '{$x->m(`echo }',
    'OUTER;',
    '// keep`)}',
    'OUTER;',
    '// remove',
  ].join('\n');
  const expected = [
    '$t = <<<OUTER',
    '{$x->m(`echo }',
    'OUTER;',
    '// keep`)}',
    'OUTER;',
    '',
  ].join('\n');

  assert.equal(stripComments(code, 'php'), expected);
});

test('php keeps nested interpolation inside a quoted argument', () => {
  const code = [
    '$t = <<<OUTER',
    '{$x->m("{$values["}"]}',
    'OUTER;',
    '// keep',
    '")}',
    'OUTER;',
    '// remove',
  ].join('\n');
  const expected = [
    '$t = <<<OUTER',
    '{$x->m("{$values["}"]}',
    'OUTER;',
    '// keep',
    '")}',
    'OUTER;',
    '',
  ].join('\n');

  assert.equal(stripComments(code, 'php'), expected);
});

test('php recognizes a heredoc closing identifier after a lone carriage return', () => {
  const code = '$t = <<<EOT\nhello\rEOT;\r// remove\recho $t; # remove';
  const expected = '$t = <<<EOT\nhello\rEOT;\r\recho $t; ';

  assert.equal(stripComments(code, 'php'), expected);
});

test('php preserves an unterminated heredoc instead of stripping inside it', () => {
  const code = '$t = <<<EOT\nline // keep\nline # keep\n';

  assert.equal(stripComments(code, 'php'), code);
});

test('php still strips comments outside a heredoc on the same file', () => {
  const code = '# remove\n$t = <<<EOT\n# keep\nEOT; /* remove */\n$z = 3;';

  assert.equal(stripComments(code, 'php'), '\n$t = <<<EOT\n# keep\nEOT; \n$z = 3;');
});


test('dockerfile preserves quoted heredoc bodies and strips comments after them', () => {
  const code = [
    '# syntax=docker/dockerfile:1',
    'FROM alpine',
    "RUN <<'EOF'",
    '# This line is part of the command input',
    'echo ready # also literal',
    'EOF',
    '# remove',
    'RUN echo done',
  ].join('\n');
  const expected = [
    '',
    'FROM alpine',
    "RUN <<'EOF'",
    '# This line is part of the command input',
    'echo ready # also literal',
    'EOF',
    '',
    'RUN echo done',
  ].join('\n');
  assert.equal(stripComments(code, 'dockerfile'), expected);
});

test('dockerfile preserves unquoted and tab-stripping heredoc bodies', () => {
  const code = 'COPY <<EOF /app/message.txt\n# keep\nEOF\nRUN <<-SCRIPT\n\t# keep too\n\tSCRIPT\n# remove\n';
  const expected = 'COPY <<EOF /app/message.txt\n# keep\nEOF\nRUN <<-SCRIPT\n\t# keep too\n\tSCRIPT\n\n';
  assert.equal(stripComments(code, 'dockerfile'), expected);
});

test('dockerfile preserves multiple heredoc bodies in order', () => {
  const code = 'COPY <<ONE <<TWO /app/\n# first\nONE\n# second\nTWO\n# remove\n';
  const expected = 'COPY <<ONE <<TWO /app/\n# first\nONE\n# second\nTWO\n\n';
  assert.equal(stripComments(code, 'dockerfile'), expected);
});

test('dockerfile preserves an unterminated heredoc', () => {
  const code = 'RUN <<EOF\n# keep\n';
  assert.equal(stripComments(code, 'dockerfile'), code);
});


test('dockerfile preserves heredoc bodies when the opener is on a continued line', () => {
  const code = [
    'FROM alpine',
    'RUN echo preparing \\',
    "    <<'EOF'",
    '# This line is part of the command input',
    'echo ready # also literal',
    'EOF',
    '# remove',
    'RUN echo done',
  ].join('\n');
  const expected = [
    'FROM alpine',
    'RUN echo preparing \\',
    "    <<'EOF'",
    '# This line is part of the command input',
    'echo ready # also literal',
    'EOF',
    '',
    'RUN echo done',
  ].join('\n');
  assert.equal(stripComments(code, 'dockerfile'), expected);
});

test('dockerfile preserves heredocs whose openers span continued lines', () => {
  const code = 'COPY <<ONE \\\n    <<TWO /app/\n# first\nONE\n# second\nTWO\n# remove\n';
  const expected = 'COPY <<ONE \\\n    <<TWO /app/\n# first\nONE\n# second\nTWO\n\n';
  assert.equal(stripComments(code, 'dockerfile'), expected);
});

test('dockerfile does not treat a continued non-heredoc instruction as a heredoc', () => {
  const code = 'ENV MESSAGE=hello \\\n    <<EOF\n# remove\nEOF\n';
  const expected = 'ENV MESSAGE=hello \\\n    <<EOF\n\nEOF\n';
  assert.equal(stripComments(code, 'dockerfile'), expected);
});


test('Ruby percent literals preserve hashes, nesting, escapes, and interpolation', () => {
  const source = [
    'single = %q{outer {nested} # keep}',
    'double = %Q[#{value} # keep]',
    'regex = %r!https://example.test/#fragment!',
    'words = %w(one two\\ three)',
    'symbols = %i[first second]',
    'percentSymbol = %s(comment # keep)',
    'command = %x(echo # literal)',
    'escaped = %q{keep \\} # still literal}',
    'after = 1 # remove'
  ].join('\n');
  const expected = [
    'single = %q{outer {nested} # keep}',
    'double = %Q[#{value} # keep]',
    'regex = %r!https://example.test/#fragment!',
    'words = %w(one two\\ three)',
    'symbols = %i[first second]',
    'percentSymbol = %s(comment # keep)',
    'command = %x(echo # literal)',
    'escaped = %q{keep \\} # still literal}',
    'after = 1 '
  ].join('\n');
  assert.equal(stripComments(source, 'ruby'), expected);
});

test('Elixir sigils preserve hashes and paired delimiters while ordinary comments are removed', () => {
  const source = [
    'text = ~s(# keep #{value})',
    'regex = ~r{https?://example.test/#path}',
    'words = ~w[one two # literal]',
    'charlist = ~c(# literal)',
    'raw = ~S{# literal}',
    'multiline = ~s{',
    '  # keep',
    '  #{value}',
    '}',
    'after = 1 # remove'
  ].join('\n');
  const expected = [
    'text = ~s(# keep #{value})',
    'regex = ~r{https?://example.test/#path}',
    'words = ~w[one two # literal]',
    'charlist = ~c(# literal)',
    'raw = ~S{# literal}',
    'multiline = ~s{',
    '  # keep',
    '  #{value}',
    '}',
    'after = 1 '
  ].join('\n');
  assert.equal(stripComments(source, 'elixir'), expected);
});

test('CMake strips bracket and line comments without changing quoted or bracket arguments', () => {
  const source = [
    'set(NAME "hash#inside") # remove',
    'message("keep # and ;")',
    '#[=[ first line',
    '# hash inside bracket comment',
    ']=]',
    'set(ARG [=[literal # not a comment',
    'second line]=])',
    '# full-line comment',
    '#[[ simple bracket comment ]]',
    'set(READY yes)'
  ].join('\n');
  const expected = [
    'set(NAME "hash#inside") ',
    'message("keep # and ;")',
    '',
    '',
    '',
    'set(ARG [=[literal # not a comment',
    'second line]=])',
    '',
    '',
    'set(READY yes)'
  ].join('\n');
  assert.equal(stripComments(source, 'cmake'), expected);
});


test('Git ignore strips full-line comments but preserves escaped hashes and inline hash patterns', () => {
  const source = '# section\n  # indented comment\n\\#literal\n*.log # not an inline comment in gitignore\n!important.log\n';
  const expected = '\n  \n\\#literal\n*.log # not an inline comment in gitignore\n!important.log\n';
  assert.equal(stripComments(source, 'gitignore'), expected);
});

test('Java properties strips full-line hash and bang comments but preserves continuations', () => {
  const source = [
    '# file comment',
    '! another comment',
    '  # indented comment',
    'key=value#literal',
    'escaped=\\#literal',
    'continued=value\\',
    '  # continuation content',
    'next=1',
  ].join('\n');
  const expected = [
    '',
    '',
    '  ',
    'key=value#literal',
    'escaped=\\#literal',
    'continued=value\\',
    '  # continuation content',
    'next=1',
  ].join('\n');
  assert.equal(stripComments(source, 'properties'), expected);
});

test('GraphQL preserves hashes in normal and block strings while stripping comments', () => {
  const source = [
    '# schema note',
    'query Story {',
    '  story(id: "item#42") {',
    '    title',
    '    summary',
    '  }',
    '}',
    'type Article {',
    '  excerpt: String = """',
    '    # this is block-string content',
    '    keep the hash',
    '  """',
    '  id: ID',
    '} # trailing comment',
  ].join('\n');
  const expected = [
    '',
    'query Story {',
    '  story(id: "item#42") {',
    '    title',
    '    summary',
    '  }',
    '}',
    'type Article {',
    '  excerpt: String = """',
    '    # this is block-string content',
    '    keep the hash',
    '  """',
    '  id: ID',
    '} ',
  ].join('\n');
  assert.equal(stripComments(source, 'graphql'), expected);
});

test('EditorConfig strips full-line hash and semicolon comments, not inline property values', () => {
  const source = '# generated defaults\nroot = true\n; platform note\n[*.js]\ncharset = utf-8 # literal value\nindent_style = space ; value\n';
  const expected = '\nroot = true\n\n[*.js]\ncharset = utf-8 # literal value\nindent_style = space ; value\n';
  assert.equal(stripComments(source, 'editorconfig'), expected);
});


test('shell comments are removed only at command and word boundaries', () => {
  const dollar = String.fromCharCode(36);
  const source = [
    '#!/usr/bin/env bash',
    'name=release#candidate',
    'short=' + dollar + '{name#release}',
    'long=' + dollar + '{name##release}',
    'printf "%s\\n" "$name" # trailing comment',
    'echo escaped\\#hash',
    'echo "# inside quotes"',
    '  # full-line comment',
    'echo yes; # command-boundary comment',
  ].join('\n') + '\n';
  const expected = [
    '#!/usr/bin/env bash',
    'name=release#candidate',
    'short=' + dollar + '{name#release}',
    'long=' + dollar + '{name##release}',
    'printf "%s\\n" "$name" ',
    'echo escaped\\#hash',
    'echo "# inside quotes"',
    '  ',
    'echo yes; ',
  ].join('\n') + '\n';
  assert.equal(stripComments(source, 'shell'), expected);
});

test('JavaScript and TypeScript preserve only allowlisted toolchain comments when opted in', () => {
  const template = String.fromCharCode(96);
  const source = [
    '/*#__PURE__*/ const pure = makeValue();',
    '/* webpackChunkName: "lazy" */ import("./lazy.js");',
    '// @vite-ignore',
    '/* istanbul ignore next */',
    'const quoted = "/*#__PURE__*/ // @vite-ignore";',
    'const template = ' + template + '/* @vite-ignore */ // @vite-env-only' + template + ';',
    '/* ordinary comment */',
  ].join('\n');
  for (const language of ['javascript', 'typescript']) {
    const normal = stripComments(source, language);
    assert.doesNotMatch(normal, /^\/\*#__PURE__\*\//m);
    assert.doesNotMatch(normal, /webpackChunkName/);
    assert.doesNotMatch(normal, /^\/\/ @vite-ignore$/m);
    assert.doesNotMatch(normal, /^\/\* istanbul ignore next \*\/$/m);
    assert.ok(normal.includes('"/*#__PURE__*/ // @vite-ignore"'));
    assert.ok(normal.includes('/* @vite-ignore */ // @vite-env-only'));

    const preserved = stripComments(source, language, { preserveToolchainDirectives: true });
    for (const directive of ['/*#__PURE__*/', 'webpackChunkName: "lazy"', '// @vite-ignore', '/* istanbul ignore next */']) {
      assert.ok(preserved.includes(directive), directive);
    }
    assert.doesNotMatch(preserved, /ordinary comment/);
  }
});


test('precomputed block delimiter order preserves all supported block-comment forms', () => {
  const pascal = "begin { brace comment } value := 1; (* paren comment *) end;";
  assert.equal(stripComments(pascal, 'pascal'), "begin  value := 1;  end;");

  const generic = '<!-- html comment --> const value = "/* keep */"; /* c-style comment */';
  assert.equal(stripComments(generic, 'generic'), ' const value = "/* keep */"; ');

  const d = 'int value = 1; /+ outer /+ nested +/ tail +/ /* c-style */';
  assert.equal(stripComments(d, 'd'), 'int value = 1;  ');
});

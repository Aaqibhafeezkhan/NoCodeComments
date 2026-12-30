import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { detectLanguageByFilename, getProfiles, profiles } from '../src/languages.js';
import { stripComments } from '../src/comment-stripper.js';

test('Protocol Buffers preserves schema tokens and both quote styles', async () => {
  const [source, expected] = await Promise.all([
    readFile(new URL('./fixtures/protobuf.input.proto', import.meta.url), 'utf8'),
    readFile(new URL('./fixtures/protobuf.expected.proto', import.meta.url), 'utf8'),
  ]);

  assert.equal(stripComments(source, 'protobuf'), expected);
});

test('Protocol Buffers keeps comment-like text in an unterminated string', () => {
  const source = 'option (catalog_note) = "unterminated // literal /* literal */';
  assert.equal(stripComments(source, 'protobuf'), source);
});

test('dotenv strips comments while preserving quoted hashes and URL fragments', () => {
  const values = [
    'URL=https://example.test/a?x=1#section',
    'TITLE=O\'Reilly',
    'EMPTY=',
    'SINGLE=\'it\\\'s #literal\'',
    'DOUBLE = "say \\"hi\\" #literal"',
  ];
  const source = '# settings\r\n' + values.map(value => value + ' # note\r\n').join('');
  const expected = '\r\n' + values.map(value => value + ' \r\n').join('');
  assert.equal(stripComments(source, 'dotenv'), expected);
});

test('dotenv keeps multiline and unterminated quoted values intact', () => {
  const source = 'TEXT="first\n# inside\nlast" # outside\nOPEN=\'line\n# keep';
  assert.equal(stripComments(source, 'dotenv'), source.replace('# outside', ''));
});

test('TOML keeps hashes in quoted keys and values', () => {
  const source = "# section\r\n\"key#1\" = 'value#2\\' # note\r\n";
  assert.equal(stripComments(source, 'toml'), "\r\n\"key#1\" = 'value#2\\' \r\n");
});

test('Starlark has a discoverable profile and matches .bzl and .star files', () => {
  assert.deepEqual(getProfiles().find(profile => profile.id === 'starlark'), {
    id: 'starlark', name: 'Starlark',
  });
  assert.equal(detectLanguageByFilename('rules/build.bzl'), 'starlark');
  assert.equal(detectLanguageByFilename('rules\\BUILD.STAR'), 'starlark');
  assert.equal(detectLanguageByFilename('rules/build.py'), 'python');
});

test('Starlark strips # comments while preserving strings and floor division', () => {
  const statements = [
    'label = "//pkg:target#name"',
    "text = 'it\\'s #literal'",
    'pattern = r"say \\"hi\\" #literal"',
    'size = 8 // 2',
    'value = 1',
  ];
  const source = '# setup\r\n' + statements.map(statement => statement + ' # noqa\r\n').join('');
  const expected = '\r\n' + statements.map(statement => statement + ' \r\n').join('');
  assert.equal(stripComments(source, 'starlark'), expected);
});

test('Starlark preserves both forms of triple-quoted docstrings', () => {
  for (const quote of ['"', "'"]) {
    const delimiter = quote.repeat(3);
    const literal = `${delimiter}First line\n${quote.repeat(2)} # inside\n${delimiter}`;
    const source = `${literal} # outside\n# remove\nvalue = 1 # trailing`;
    const expected = `${literal} \n\nvalue = 1 `;
    assert.equal(stripComments(source, 'starlark'), expected);

    const unfinished = `text = ${delimiter}first line\n${quote} # still inside`;
    assert.equal(stripComments(unfinished, 'starlark'), unfinished);
  }
});

test('every registered language profile has a representative delimiter regression',()=>{
  for(const [id,profile] of Object.entries(profiles)) {
    const marker=profile.line.find(value=>value!=="'")||profile.keywordLine?.[0];
    if(marker) {
      const keyword=marker==='REM';
      if(profile.wholeLineComments) {
        const source=keyword?'before\nREM fixture\nafter = \"https://example.test//keep\"':`before\n${marker} fixture\nafter = \"https://example.test//keep\"`;
        const expected=keyword?'before\n\nafter = \"https://example.test//keep\"':`before\n\nafter = \"https://example.test//keep\"`;
        assert.equal(stripComments(source,id),expected,`Unexpected whole-line comment behavior for ${profile.name}`);
        continue;
      }
      const source=keyword?'before\nREM fixture\nafter = "https://example.test//keep"':`before ${marker} fixture\nafter = "https://example.test//keep"`;
      const expected=keyword?'before\n\nafter = "https://example.test//keep"':'before \nafter = "https://example.test//keep"';
      assert.equal(stripComments(source,id),expected,`Unexpected line-comment behavior for ${profile.name}`);
      continue;
    }
    const block=profile.block[0];
    assert.ok(block,`No comment delimiter available for ${profile.name}`);
    const source=`before ${block[0]} fixture ${block[1]} after`;
    assert.equal(stripComments(source,id),'before  after',`Unexpected block-comment behavior for ${profile.name}`);
  }
});

test('SCSS and Less strip // comments while CSS leaves them alone', () => {
  const source = 'a { background: url(//cdn.example.test/x.png); } // note\nb { color: red; }';
  assert.equal(stripComments(source, 'scss'), 'a { background: url(//cdn.example.test/x.png); } \nb { color: red; }');
  assert.equal(stripComments(source, 'less'), 'a { background: url(//cdn.example.test/x.png); } \nb { color: red; }');
  assert.equal(stripComments(source, 'css'), source);
});


test('INI strips full-line comments but preserves inline markers and quoted values', () => {
  const source = '; section\r\n[items]\r\nkey = value#literal\r\ninline = value ; literal\r\n  # note\r\nenabled = true\r\n';
  const expected = '\r\n[items]\r\nkey = value#literal\r\ninline = value ; literal\r\n  \r\nenabled = true\r\n';
  assert.equal(stripComments(source, 'ini'), expected);
});


test('Java properties full-line comments respect line continuation', () => {
  const source = 'key=value\\\n  # continued value\n# actual comment\nnext=value\n';
  const expected = 'key=value\\\n  # continued value\n\nnext=value\n';
  assert.equal(stripComments(source, 'properties'), expected);
});


test('Nix detects .nix files and preserves nested comments inside strings', () => {
  assert.equal(detectLanguageByFilename('config/default.nix'), 'nix');
  const dollar = String.fromCharCode(36);
  const source = [
    'url = "https://example.test/#keep"; # remove',
    "message = ''",
    '  # keep',
    '  /* keep */',
    "  literal interpolation: ''" + dollar + "{value}",
    "  literal apostrophes: '''",
    "  escaped newline: ''\\n",
    "'';",
    'value = 1; /* outer /* nested */ block */ # trailing',
  ].join('\n');
  const expected = [
    'url = "https://example.test/#keep"; ',
    "message = ''",
    '  # keep',
    '  /* keep */',
    "  literal interpolation: ''" + dollar + "{value}",
    "  literal apostrophes: '''",
    "  escaped newline: ''\\n",
    "'';",
    'value = 1;  ',
  ].join('\n');
  assert.equal(stripComments(source, 'nix'), expected);
});

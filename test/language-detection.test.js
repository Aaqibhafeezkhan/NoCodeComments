import test from 'node:test';
import assert from 'node:assert/strict';
import { detectLanguageByContent, detectLanguageByFilename, languageMismatch } from '../src/languages.js';
import { stripComments } from '../src/comment-stripper.js';

test('dotenv recognizes environment filenames and leaves other dotfiles alone', () => {
  for (const name of ['.env', 'app/.env.local', '.env.production', 'config\\.ENV.TEST.LOCAL']) {
    assert.equal(detectLanguageByFilename(name), 'dotenv', name);
  }
  assert.equal(detectLanguageByFilename('.envrc'), 'generic');
  assert.equal(detectLanguageByFilename('.environment'), 'generic');
  assert.equal(detectLanguageByFilename('setup.env.js'), 'javascript');
});

test('auto detection handles JavaScript default, namespace, and named imports', () => {
  for (const source of [
    "import React from 'react';\nconst App = () => React.createElement('div'); // remove",
    'import * as fs from "node:fs"; // remove',
    'import {\n  join as joinPath,\n} from "node:path"; // remove',
    'import React, { useState } from "react"; // remove',
  ]) {
    const language = detectLanguageByContent(source);
    assert.equal(language, 'javascript');
    const actual = stripComments(source, language);
    assert.equal(actual, stripComments(source, 'javascript'));
    assert.ok(!actual.includes('// remove'));
  }
});

test('Python imports and typed JavaScript modules retain their profiles', () => {
  assert.equal(detectLanguageByContent('import os.path as path\n# note'), 'python');
  assert.equal(detectLanguageByContent('from pathlib import Path\n# note'), 'python');
  assert.equal(detectLanguageByContent('import a, b\n# note'), 'python');
  assert.equal(
    detectLanguageByContent('import React from "react";\nconst name: string = "App";'),
    'typescript',
  );
});


test('TypeScript module filenames use the TypeScript profile', () => {
  for (const name of ['app.ts', 'App.tsx', 'src/index.mts', 'config\\vite.CTS', 'types.d.mts']) {
    assert.equal(detectLanguageByFilename(name), 'typescript', name);
  }

  const source = "const url: string = 'https://example.test//keep'; // remove\nconst text = `/* keep */ ${name /* remove */}`;";
  const expected = "const url: string = 'https://example.test//keep'; \nconst text = `/* keep */ ${name }`;";
  for (const alias of ['typescript', 'mts', 'cts']) assert.equal(stripComments(source, alias), expected, alias);
});


test('INI and CMake filenames resolve to their dedicated profiles', () => {
  assert.equal(detectLanguageByFilename('settings.ini'), 'ini');
  assert.equal(detectLanguageByFilename('app/config.CFG'), 'ini');
  assert.equal(detectLanguageByFilename('CMakeLists.txt'), 'cmake');
  assert.equal(detectLanguageByFilename('build/project.cmake'), 'cmake');
});

test('Protocol Buffers filenames resolve to their dedicated profile', () => {
  for (const name of ['schema.proto', 'api/v1/catalog.proto', 'api\\CATALOG.PROTO']) {
    assert.equal(detectLanguageByFilename(name), 'protobuf', name);
  }
  assert.equal(detectLanguageByFilename('schema.proto.bak'), 'generic');
});


test('Gitignore, Java properties, GraphQL, and EditorConfig filenames resolve to their profiles', () => {
  assert.equal(detectLanguageByFilename('.gitignore'), 'gitignore');
  assert.equal(detectLanguageByFilename('repo/.gitignore'), 'gitignore');
  assert.equal(detectLanguageByFilename('application.properties'), 'properties');
  assert.equal(detectLanguageByFilename('schema.graphql'), 'graphql');
  assert.equal(detectLanguageByFilename('schema.gql'), 'graphql');
  assert.equal(detectLanguageByFilename('.editorconfig'), 'editorconfig');
});

test('GraphQL operation and type definitions can be detected by content', () => {
  assert.equal(detectLanguageByContent('query Books { books { title } }'), 'graphql');
  assert.equal(detectLanguageByContent('type Book { title: String }'), 'graphql');
});

test('common direct, env, and env -S shebangs detect language and preserve the shebang line', () => {
  assert.equal(detectLanguageByContent('#!/usr/bin/python3\nprint("hi")'), 'python');
  assert.equal(detectLanguageByContent('#!/usr/bin/env -S python3 -u\nprint("hi")'), 'python');
  assert.equal(detectLanguageByContent('#!/usr/bin/env node\nconsole.log("hi")'), 'javascript');
  assert.equal(detectLanguageByContent('#!/usr/bin/env -S node --no-warnings\nconsole.log("hi")'), 'javascript');
  assert.equal(detectLanguageByContent('#!/bin/bash\necho hi'), 'shell');
  assert.equal(detectLanguageByContent('#!/usr/bin/env sh\necho hi'), 'shell');
  assert.equal(detectLanguageByContent('#!/usr/bin/env ruby\nputs "hi"'), 'ruby');
  assert.equal(detectLanguageByContent('#!/usr/bin/perl\nprint "hi";'), 'perl');
  assert.equal(detectLanguageByContent('#!/usr/bin/env unknownlang\nplain text'), 'generic');
  assert.equal(detectLanguageByContent('#!/usr/bin/env python3\nconst x = 1; // js heuristic'), 'python');

  const pyScript = '#!/usr/bin/env python3\ntext = """line # keep"""\n# remove\nprint(text)\n';
  const pyLang = detectLanguageByContent(pyScript);
  assert.equal(pyLang, 'python');
  assert.equal(
    stripComments(pyScript, pyLang),
    '#!/usr/bin/env python3\ntext = """line # keep"""\n\nprint(text)\n',
  );

  const nodeScript = '#!/usr/bin/env node\n// remove\nconsole.log("ok");\n';
  assert.equal(
    stripComments(nodeScript, detectLanguageByContent(nodeScript)),
    '#!/usr/bin/env node\n\nconsole.log("ok");\n',
  );

  const escript = '#!/usr/bin/env escript\n% remove\nmain(_) -> ok.\n';
  const escriptLang = detectLanguageByContent(escript);
  assert.equal(escriptLang, 'erlang');
  assert.equal(
    stripComments(escript, escriptLang),
    '#!/usr/bin/env escript\n\nmain(_) -> ok.\n',
  );
});

test('env -S uses the interpreter, not an option value or a later argument', () => {
  assert.equal(detectLanguageByContent('#!/usr/bin/env  -S  node --no-warnings\r\n'), 'javascript');
  assert.equal(detectLanguageByContent('#!/usr/bin/env -S -u node /usr/bin/python3.12 -u\n'), 'python');
  assert.equal(detectLanguageByContent('#!/usr/bin/env -S unknown node\n'), 'generic');
});

test('a manually selected language that disagrees with the filename is a mismatch', () => {
  assert.deepEqual(languageMismatch('app.js', 'python'), { detected: 'javascript', selected: 'python' });
  assert.deepEqual(languageMismatch('src/main.py', 'javascript'), { detected: 'python', selected: 'javascript' });
  assert.deepEqual(languageMismatch('Dockerfile', 'shell'), { detected: 'dockerfile', selected: 'shell' });
});

test('matching, unknown, auto and pasted source are not mismatches', () => {
  assert.equal(languageMismatch('app.js', 'javascript'), null);
  assert.equal(languageMismatch('app.tsx', 'typescript'), null);
  assert.equal(languageMismatch('notes.unknownext', 'python'), null);
  assert.equal(languageMismatch('README', 'python'), null);
  assert.equal(languageMismatch('app.js', 'auto'), null);
  assert.equal(languageMismatch('', 'python'), null);
  assert.equal(languageMismatch(null, 'python'), null);
});

test('Objective-C needs strong evidence in a shared .m file', () => {
  for (const source of ['#import <Foundation/Foundation.h>', '@implementation AppDelegate', '  @interface Item : NSObject']) {
    assert.equal(detectLanguageByFilename('src/Thing.M', source), 'objectivec');
  }
  assert.equal(detectLanguageByFilename('file.mm'), 'objectivec');
  assert.equal(detectLanguageByFilename('file.m'), 'matlab');
  for (const source of ['x = 2;', '% @implementation Apple', "text = '@interface Foo';", 'f = @myfun;']) {
    assert.equal(detectLanguageByFilename('calc.m', source), 'matlab');
  }
  assert.equal(stripComments('NSString *s = @"// keep"; // remove', 'objectivec'), 'NSString *s = @"// keep"; ');
});

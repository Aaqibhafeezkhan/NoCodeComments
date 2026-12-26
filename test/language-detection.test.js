import test from 'node:test';
import assert from 'node:assert/strict';
import { detectLanguageByContent, detectLanguageByFilename } from '../src/languages.js';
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


test('C++ and CUDA filenames use the C++ profile', () => {
  for (const name of ['a.cc', 'a.cpp', 'a.cxx', 'a.hpp', 'a.hh', 'a.hxx', 'kernels/blur.cu', 'include\\BLUR.CUH']) {
    assert.equal(detectLanguageByFilename(name), 'cpp', name);
  }
});


test('INI and CMake filenames resolve to their dedicated profiles', () => {
  assert.equal(detectLanguageByFilename('settings.ini'), 'ini');
  assert.equal(detectLanguageByFilename('app/config.CFG'), 'ini');
  assert.equal(detectLanguageByFilename('CMakeLists.txt'), 'cmake');
  assert.equal(detectLanguageByFilename('build/project.cmake'), 'cmake');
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

import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

const swift = code => stripComments(code, 'swift');

test('keeps a leading tools-version directive exactly', () => {
  for (const directive of [
    '// swift-tools-version: 6.0',
    '// swift-tools-version:5.9',
    '//swift-tools-version:5.3.1',
    '//  Swift-Tools-Version: 5.10  ',
    '// swift-tools-version: 6.1-dev',
    '// swift-tools-version:5.3;(experimental)',
  ]) {
    for (const eol of ['\n', '\r\n']) {
      const code = `${directive}${eol}import PackageDescription${eol}`;
      assert.equal(swift(code), code);
    }
    assert.equal(swift(directive), directive);
  }
  assert.equal(swift('\n\n// swift-tools-version: 6.0\n'), '\n\n// swift-tools-version: 6.0\n');
});

test('strips the ordinary comments of the manifest', () => {
  assert.equal(
    swift('// swift-tools-version: 6.0\n// The manifest\nimport PackageDescription // SwiftPM\n/* a /* b */ c */let package = Package(name: "a//b")\n'),
    '// swift-tools-version: 6.0\n\nimport PackageDescription \nlet package = Package(name: "a//b")\n',
  );
});

test('a file without the directive loses all its comments', () => {
  assert.equal(swift('// Hello\nlet a = 1 // one\n'), '\nlet a = 1 \n');
});

test('comments that only mention the directive are removed', () => {
  for (const comment of [
    '// see swift-tools-version: 6.0',
    '// swift-tools-version',
    '// swift-tools-version: latest',
    '// swift-tools-version: 6.0 is required',
    '/// swift-tools-version: 6.0',
    '/* swift-tools-version: 6.0 */',
  ]) assert.equal(swift(`${comment}\nlet a = 1\n`), '\nlet a = 1\n', comment);
});

test('the directive counts only before everything else', () => {
  assert.equal(swift('import A\n// swift-tools-version: 6.0\n'), 'import A\n\n');
  assert.equal(swift('// Copyright\n// swift-tools-version: 6.0\n'), '\n\n');
});

test('other languages do not keep it', () => {
  assert.equal(stripComments('// swift-tools-version: 6.0\nlet a;\n', 'javascript'), '\nlet a;\n');
});

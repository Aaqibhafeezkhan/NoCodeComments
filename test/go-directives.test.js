import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

const go = (code) => stripComments(code, 'go');

test('keeps a file that has only directives', () => {
  const code = '//go:build linux && !cgo\n// +build linux,!cgo\n\npackage main\n';
  assert.equal(go(code), code);
  assert.equal(go(code.replaceAll('\n', '\r\n')), code.replaceAll('\n', '\r\n'));
  assert.equal(go('//go:build ignore'), '//go:build ignore');
});

test('keeps documented //go: directives exactly and in place', () => {
  for (const directive of [
    '//go:build linux',
    '//go:debug panicnil=1',
    '//go:embed assets/message.txt "a b.txt"',
    '//go:fix inline',
    '//go:generate stringer -type=Pill // args',
    '//go:linkname now time.now',
    '//go:noescape',
    '//go:noinline',
    '//go:norace',
    '//go:nosplit',
    '//go:uintptrescapes',
    '//go:wasmexport add',
    '//go:wasmimport env log',
  ]) {
    const code = `package main\n\n${directive}  \nfunc f() {}\n`;
    assert.equal(go(code), code);
  }
});

test('strips ordinary comments next to directives', () => {
  assert.equal(
    go('// Copyright\n\n//go:build linux\n\n// Package a does a. /* b */\npackage a // a\n\n/* c\n//go:noinline\n*/\nfunc f() {}\n'),
    '\n\n//go:build linux\n\n\npackage a \n\n\n\n\nfunc f() {}\n',
  );
});

test('keeps embedded-file declarations, also indented in a var block', () => {
  assert.equal(
    go('import _ "embed"\n\n// Message is the text.\n//go:embed message.txt\nvar message string\n\nvar (\n\t// data\n\t//go:embed data.bin\n\tdata []byte // raw\n)\n'),
    'import _ "embed"\n\n\n//go:embed message.txt\nvar message string\n\nvar (\n\t\n\t//go:embed data.bin\n\tdata []byte \n)\n',
  );
});

test('strips comments that only look like directives', () => {
  for (const comment of ['// go:build linux', '// see //go:build', '//go: build', '//go:', '//go:Build linux', '//go:build,linux', '//gogo:build x', '// +builder x', '//go:embed. is cool']) {
    assert.equal(go(`${comment}\n\npackage a\n`), '\n\npackage a\n');
  }
  assert.equal(go('x := 1 //go:noinline\n'), 'x := 1 \n');
  assert.equal(go('/* a */ //go:noinline\n'), ' \n');
});

test('keeps // +build only where Go reads it', () => {
  // Several lines, with and without the space, and comments before the blank line.
  assert.equal(go('// License\n\n//+build linux\n// +build amd64\n// note\n\n/* more */\npackage a\n'), '\n\n//+build linux\n// +build amd64\n\n\n\npackage a\n');
  // No blank line before the package clause: this is package documentation. Keeping
  // the line and stripping the next one would turn it into a real constraint.
  assert.equal(go('// +build linux\n// Package a does a.\npackage a\n'), '\n\npackage a\n');
  // Go stops looking at the first block comment.
  assert.equal(go('// +build linux\n/* a */\n\npackage a\n'), '\n\n\npackage a\n');
  assert.equal(go('/* a */\n// +build linux\n\npackage a\n'), '\n\n\npackage a\n');
  assert.equal(go('package a\n\n// +build linux\n\nvar x int\n'), 'package a\n\n\n\nvar x int\n');
});

test('reads the top of the file like Go does', () => {
  // Go skips a byte order mark, and a line with only a form feed is blank.
  for (const code of ['\uFEFF//go:build ignore\n\npackage a\n', '\uFEFF// +build ignore\n\npackage a\n', '// +build ignore\n\f\npackage a\n']) {
    assert.equal(go(code), code);
  }
});

test('leaves directives in strings and in other languages alone', () => {
  const code = 'var s = `\n//go:build x\n// +build y\n`\n';
  assert.equal(go(code), code);
  assert.equal(stripComments('//go:build linux\nint x;\n', 'c'), '\nint x;\n');
});

test('stays fast with many directives and an unclosed comment', () => {
  const started = performance.now();
  go('// +build linux\n'.repeat(3000) + '/*' + '*'.repeat(20000));
  go('//go:noinline\nfunc f() {}\n'.repeat(20000));
  go('// +build linux\n'.repeat(20000));
  go('// +build linux\n'.repeat(20000) + '\npackage a\n');
  go('/'.repeat(5000) + '\npackage a\n\n// +build linux\n\nvar x int\n');
  assert.ok(performance.now() - started < 5000);
});

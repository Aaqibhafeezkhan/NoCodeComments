import test from 'node:test';
import assert from 'node:assert/strict';
import { detectLanguageByFilename } from '../src/languages.js';
import { stripComments } from '../src/comment-stripper.js';

const strip = source => stripComments(source, 'makefile');
const keeps = source => assert.equal(strip(source), source);

test('Makefile names use the Makefile profile and shell files stay Shell', () => {
  for (const name of ['Makefile', 'makefile', 'MAKEFILE', 'src\\Makefile', 'GNUmakefile', 'rules/common.mk']) {
    assert.equal(detectLanguageByFilename(name), 'makefile', name);
  }
  for (const name of ['build.sh', 'a.bash', 'a.zsh', 'a.fish', 'a.ksh']) {
    assert.equal(detectLanguageByFilename(name), 'shell', name);
  }
});

test('Makefile removes comments from assignments, rules and directives', () => {
  assert.equal(
    strip('# top\r\nCC = gcc # compiler\r\n  # indented\r\nall: app # default\r\nifeq ($(A),b) # when b\r\nendif # A\r\n'),
    '\r\nCC = gcc \r\n  \r\nall: app \r\nifeq ($(A),b) \r\nendif \r\n',
  );
  assert.equal(strip('TEXT = "a # b"'), 'TEXT = "a ', 'make gives quotes no meaning');
  assert.equal(strip('A := x ; y # note\nB ::= x ; y # note\nC ?= x; y # note'), 'A := x ; y \nB ::= x ; y \nC ?= x; y ');
});

test('Makefile keeps escaped hashes and unclear backslashes', () => {
  assert.equal(strip('COLOR = \\#fff # white'), 'COLOR = \\#fff ');
  assert.equal(strip('A = \\\\\\#b # c'), 'A = \\\\\\#b ');
  assert.equal(strip('A = c:\\dir # note'), 'A = c:\\dir ');
  assert.equal(strip('A = $# comment'), 'A = $');
  keeps('A = dir\\\\# note');
});

test('Makefile continuations join comments and values, not the next logical line', () => {
  assert.equal(strip('A = 1 # one \\\n  still a comment\nB = 2'), 'A = 1 \n\nB = 2');
  assert.equal(strip('# one \\\n# two \\\nthree\nB = 2'), '\n\n\nB = 2');
  assert.equal(strip('# not continued \\\\\nB = 2'), '\nB = 2');
  assert.equal(strip('A = 1 \\\n\t2 # two\nB = 3 # three'), 'A = 1 \\\n\t2 \nB = 3 ');
  assert.equal(strip('# at the end \\'), '');
});

test('Makefile keeps recipes', () => {
  assert.equal(strip('all: # note\n\t# shell comment\n\techo "a # b" # c \\\n# more shell\nB = 1 # note'), 'all: \n\t# shell comment\n\techo "a # b" # c \\\n# more shell\nB = 1 ');
  keeps('all: app ; echo "#" # c \\\n  # more');
  keeps('all:: app ; echo # c');
  assert.equal(strip('.RECIPEPREFIX = >\nall:\n> echo # keep\nB = 1 # note'), '.RECIPEPREFIX = >\nall:\n> echo # keep\nB = 1 ');
});

test('Makefile keeps define bodies and hashes inside references', () => {
  assert.equal(
    strip('define RUN = # note\necho # keep\ndefine INNER\n# keep\nendef\n# keep\nendef # note\nB = 1 # note'),
    'define RUN = \necho # keep\ndefine INNER\n# keep\nendef\n# keep\nendef \nB = 1 ',
  );
  keeps('define OPEN\n# keep');
  assert.equal(strip('A := $(shell echo "(#)" | sed s/#/x/) # note'), 'A := $(shell echo "(#)" | sed s/#/x/) ');
  assert.equal(strip('A = ${call f,\\\n#,$(B)} # note'), 'A = ${call f,\\\n#,$(B)} ');
  assert.equal(strip('A = $$(b # note'), 'A = $$(b ');
});

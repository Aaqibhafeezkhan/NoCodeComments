import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

test('keeps the shebang on the first line exactly', () => {
  for (const [language, line] of [
    ['python', '#!/usr/bin/env python'],
    ['shell', '#!/bin/sh'],
    ['shell', '#!/usr/bin/env bash'],
    ['shell', '#! /bin/bash -e  # not a comment'],
    ['ruby', '#!/usr/bin/env ruby'],
    ['perl', '#!/usr/bin/perl -w'],
    ['php', '#!/usr/bin/env php'],
    ['makefile', '#!/usr/bin/make -f'],
    ['generic', '#!/usr/bin/awk -f'],
  ]) {
    for (const bom of ['', '\uFEFF']) {
      for (const eol of ['\n', '\r\n']) {
        assert.equal(stripComments(`${bom}${line}${eol}# note${eol}`, language), `${bom}${line}${eol}${eol}`, language);
      }
      assert.equal(stripComments(bom + line, language), bom + line, language);
    }
  }
});

test('keeps an apostrophe in the shebang from opening a string', () => {
  assert.equal(stripComments("#!/opt/it's/sh\necho 1 # note\n", 'shell'), "#!/opt/it's/sh\necho 1 \n");
});

test('strips #! lines that are not a shebang', () => {
  assert.equal(stripComments('\n#!/bin/sh\n', 'shell'), '\n\n');
  assert.equal(stripComments(' #!/bin/sh\n', 'shell'), ' \n');
  assert.equal(stripComments('#!/bin/sh\n#!/bin/bash\necho 1\n', 'shell'), '#!/bin/sh\n\necho 1\n');
  assert.equal(stripComments('#! just a note\nx = 1\n', 'python'), '\nx = 1\n');
  assert.equal(stripComments('#\n', 'python'), '\n');
});

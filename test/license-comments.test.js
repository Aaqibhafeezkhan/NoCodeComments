import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { stripComments, isLicenseComment } from '../src/comment-stripper.js';

const keep = { preserveLicense: true };
const cli = join(process.cwd(), 'bin/nocodecomments.js');

test('default output is unchanged: licence comments are stripped without the option', () => {
  const code = '// SPDX-License-Identifier: MIT\n/* Copyright (c) 2026 Example */\nconst x = 1; // note\n';
  assert.equal(stripComments(code, 'javascript'), '\n\nconst x = 1; \n');
  assert.equal(stripComments(code, 'javascript', {}), '\n\nconst x = 1; \n');
  assert.equal(stripComments(code, 'javascript', { preserveLicense: false }), '\n\nconst x = 1; \n');
});

test('line licence comments are kept whole, other comments still go', () => {
  const code = [
    '// SPDX-License-Identifier: Apache-2.0',
    '// SPDX-FileCopyrightText: 2026 Example',
    '# Copyright 2026 Example',
    'const x = 1; // ordinary note',
    '',
  ].join('\n');
  assert.equal(
    stripComments(code, 'javascript', keep),
    '// SPDX-License-Identifier: Apache-2.0\n// SPDX-FileCopyrightText: 2026 Example\n# Copyright 2026 Example\nconst x = 1; \n',
  );
  assert.equal(
    stripComments('# SPDX-License-Identifier: MIT\n# note\nx = 1 # note\n', 'python', keep),
    '# SPDX-License-Identifier: MIT\n\nx = 1 \n',
  );
  assert.equal(
    stripComments('-- Copyright © 2026 Example\nSELECT 1; -- note\n', 'sql', keep),
    '-- Copyright © 2026 Example\nSELECT 1; \n',
  );
});

test('block licence comments keep complete text and line endings', () => {
  const code = '/*\r\n * Copyright (c) 2026 Example\r\n * Licensed under the MIT License.\r\n */\r\nconst x = 1; /* note */\r\n';
  assert.equal(
    stripComments(code, 'javascript', keep),
    '/*\r\n * Copyright (c) 2026 Example\r\n * Licensed under the MIT License.\r\n */\r\nconst x = 1; \r\n',
  );
  assert.equal(
    stripComments('<!-- SPDX-License-Identifier: MIT --><p>x</p><!-- note -->', 'html', keep),
    '<!-- SPDX-License-Identifier: MIT --><p>x</p>',
  );
  assert.equal(
    stripComments('/** @license MIT */\n/*! keep me */\n/* @preserve */\nconst x = 1;\n', 'javascript', keep),
    '/** @license MIT */\n/*! keep me */\n/* @preserve */\nconst x = 1;\n',
  );
});

test('false positives are still stripped', () => {
  const code = [
    '// check the license plate format',
    '// copyrighted material is not copied here',
    '// SPDX is a standard we may adopt',
    '// licensed drivers only',
    '/* this license check runs at startup */',
    'const label = "SPDX-License-Identifier: MIT"; // note',
    '',
  ].join('\n');
  assert.equal(
    stripComments(code, 'javascript', keep),
    '\n\n\n\n\nconst label = "SPDX-License-Identifier: MIT"; \n',
  );
  assert.equal(isLicenseComment('// Copyright (c) 2026'), true);
  assert.equal(isLicenseComment('// copyright concerns'), false);
});

test('CLI --preserve-license and config preserveLicense opt in', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nocodecomments-license-'));
  try {
    const source = '// SPDX-License-Identifier: MIT\nconst x = 1; // note\n';
    const run = (args, input) => spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf8', input });
    assert.equal(run(['--language', 'javascript'], source).stdout, '\nconst x = 1; \n');
    const flagged = run(['--preserve-license', '--language', 'javascript'], source);
    assert.equal(flagged.status, 0, flagged.stderr);
    assert.equal(flagged.stdout, '// SPDX-License-Identifier: MIT\nconst x = 1; \n');
    await writeFile(join(root, '.nocodecomments.json'), JSON.stringify({ version: 1, preserveLicense: true }));
    assert.equal(run(['--language', 'javascript'], source).stdout, '// SPDX-License-Identifier: MIT\nconst x = 1; \n');
    await writeFile(join(root, '.nocodecomments.json'), JSON.stringify({ version: 1, preserveLicense: 'yes' }));
    assert.equal(run(['--language', 'javascript'], source).status, 2);
    assert.match(run(['--help']).stdout, /--preserve-license/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { detectLanguageByFilename, getProfiles, isKnownLanguage } from '../src/languages.js';
import { stripComments } from '../src/comment-stripper.js';

test('systemd profile is registered and detects standard unit file extensions', () => {
  assert.equal(isKnownLanguage('systemd'), true);
  assert.ok(getProfiles().some(({ id, name }) => id === 'systemd' && name === 'systemd'));
  for (const name of [
    'app.service',
    'backup.timer',
    'daemon.socket',
    'multi-user.target',
    'var-data.mount',
    'watch.path',
  ]) {
    assert.equal(detectLanguageByFilename(name), 'systemd', name);
  }
});

test('systemd strips # and ; whole-line comments while preserving values, CRLF, and continuations', () => {
  const source = [
    '# Service definition',
    '   ; Semicolon comment',
    '[Unit]',
    'Description="Worker #1; not a comment"',
    '',
    '[Service]',
    'Environment="COLOR=#ff00aa;bold=1"',
    'ExecStart=/usr/bin/app \\',
    '# continued line value',
    '  --flag="a # b; c"',
    'Restart=on-failure # keep inline text conservatively',
    '',
  ].join('\r\n');
  const expected = [
    '',
    '   ',
    '[Unit]',
    'Description="Worker #1; not a comment"',
    '',
    '[Service]',
    'Environment="COLOR=#ff00aa;bold=1"',
    'ExecStart=/usr/bin/app \\',
    '# continued line value',
    '  --flag="a # b; c"',
    'Restart=on-failure # keep inline text conservatively',
    '',
  ].join('\r\n');
  assert.equal(stripComments(source, 'systemd'), expected);
});

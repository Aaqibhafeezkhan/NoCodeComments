import test from 'node:test';
import assert from 'node:assert/strict';
import { detectLanguageByFilename, getProfiles, isKnownLanguage } from '../src/languages.js';
import { stripComments } from '../src/comment-stripper.js';

test('Nginx profile is registered and matches nginx.conf without claiming generic .conf files', () => {
  assert.equal(isKnownLanguage('nginx'), true);
  assert.ok(getProfiles().some(({ id, name }) => id === 'nginx' && name === 'Nginx'));
  assert.equal(detectLanguageByFilename('nginx.conf'), 'nginx');
  assert.equal(detectLanguageByFilename('/etc/nginx/NGINX.CONF'), 'nginx');
  assert.equal(detectLanguageByFilename('app.conf'), 'generic');
  assert.equal(detectLanguageByFilename('custom.conf'), 'generic');
});

test('Nginx strips # comments while preserving hashes in quoted values and escaped quotes', () => {
  const source = [
    '# top-level comment',
    'server {',
    '    listen 80; # HTTP port',
    '    add_header X-Note "keep # hash and \\"quoted # inner\\"" always; # trailing',
    "    add_header X-Single 'it\\'s # literal'; # end",
    '    return 200 "url=https://example.test/#section";',
    '}',
    '',
  ].join('\n');
  const expected = [
    '',
    'server {',
    '    listen 80; ',
    '    add_header X-Note "keep # hash and \\"quoted # inner\\"" always; ',
    "    add_header X-Single 'it\\'s # literal'; ",
    '    return 200 "url=https://example.test/#section";',
    '}',
    '',
  ].join('\n');
  assert.equal(stripComments(source, 'nginx'), expected);
});

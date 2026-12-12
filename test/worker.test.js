import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { stripComments } from '../src/comment-stripper.js';

test('the browser entry point parses as an ES module', () => {
  const app = fileURLToPath(new URL('../app.js', import.meta.url));
  execFileSync(process.execPath, ['--check', app], { stdio: 'pipe' });
});

test('large-input worker calls the same scanner and posts results with request identity', async () => {
  const source = await readFile(new URL('../src/comment-worker.js', import.meta.url), 'utf8');
  assert.match(source, /import \{ stripComments \}/);
  assert.match(source, /stripComments\(source,language\)/);
  assert.match(source, /postMessage\(\{id,source,language,result:/);
  const input = 'const url = "https://example.test//keep"; // remove';
  assert.equal(stripComments(input, 'javascript'), 'const url = "https://example.test//keep"; ');
});

test('browser worker uses a large-file threshold and cancels stale requests', async () => {
  const source = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(source, /WORKER_THRESHOLD=1_000_000/);
  assert.match(source, /function cancelWorker\(\)/);
  assert.match(source, /worker\.terminate\(\)/);
  assert.match(source, /fallbackToMainThread/);
});

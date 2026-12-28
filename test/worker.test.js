import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { stripComments } from '../src/comment-stripper.js';

let loads = 0;
// Runs the worker module with a stand-in for its global scope. `idle` waits until its queue is done.
async function startWorker(t) {
  const posted = [];
  const scope = Object.assign(new EventTarget(), { postMessage: message => posted.push(message) });
  const original = Object.getOwnPropertyDescriptor(globalThis, 'self');
  Object.defineProperty(globalThis, 'self', { configurable: true, writable: true, value: scope });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'self', original);
    else delete globalThis.self;
  });
  await import(`../src/comment-worker.js?load=${loads += 1}`);
  return {
    posted,
    send: data => scope.dispatchEvent(new MessageEvent('message', { data })),
    idle: () => new Promise(resolve => setTimeout(resolve, 60)),
  };
}

test('worker answers a request without a type with one message, as before', async t => {
  const worker = await startWorker(t);
  worker.send({ id: 1, source: 'a // b', language: 'javascript' });
  await worker.idle();
  assert.deepEqual(worker.posted, [{ id: 1, source: 'a // b', language: 'javascript', result: 'a ' }]);
});

test('worker cancels a waiting request and still answers the others in order', async t => {
  const worker = await startWorker(t);
  for (const id of [1, 2, 3]) worker.send({ type: 'strip', id, source: `${id} // x`, language: 'javascript' });
  worker.send({ type: 'cancel', id: 2 });
  await worker.idle();
  assert.deepEqual(worker.posted.map(({ type = 'answer', id, result }) => [type, id, result]), [
    ['cancelled', 2, undefined], ['started', 1, undefined], ['answer', 1, '1 '], ['started', 3, undefined], ['answer', 3, '3 '],
  ]);
  worker.send({ type: 'cancel', id: 3 });
  worker.send({ type: 'cancel', id: 99 });
  await worker.idle();
  assert.equal(worker.posted.length, 5, 'cancelling a finished or unknown request says nothing');
});

test('worker takes a new request after the only waiting one was cancelled', async t => {
  const worker = await startWorker(t);
  worker.send({ type: 'strip', id: 1, source: 'a', language: 'javascript' });
  worker.send({ type: 'cancel', id: 1 });
  worker.send({ type: 'strip', id: 2, source: 'b // c', language: 'javascript' });
  await worker.idle();
  assert.deepEqual(worker.posted.map(({ type = 'answer', id }) => [type, id]), [['cancelled', 1], ['started', 2], ['answer', 2]]);
});

test('worker reports malformed messages and keeps working', async t => {
  const worker = await startWorker(t);
  for (const data of [null, 'text', { id: 1 }, { id: 2, source: 5 }, { type: 'pause', id: 3, source: 'a' }]) worker.send(data);
  assert.deepEqual(worker.posted.map(({ id, error }) => [id, error]), [undefined, undefined, 1, 2, 3].map(id => [id, 'Malformed worker request']));
  worker.send({ type: 'strip', id: 4, source: 'a // b', language: 'javascript' });
  await worker.idle();
  assert.equal(worker.posted.at(-1).result, 'a ');
});

test('worker validates request IDs and languages before queueing, then recovers', async t => {
  const worker = await startWorker(t);
  worker.send({ type: 'strip', id: 7, source: 'a', language: 42 });
  worker.send({ type: 'strip', id: 8, source: 'b', language: 'not-a-language' });
  worker.send({ type: 'strip', id: { invalid: true }, source: 'c', language: 'javascript' });
  worker.send({ type: 'strip', id: 9, source: 'a // b', language: 'javascript' });
  await worker.idle();

  assert.deepEqual(worker.posted.slice(0, 3), [
    { id: 7, error: 'Malformed worker request' },
    { id: 8, error: 'Malformed worker request' },
    { error: 'Malformed worker request' },
  ]);
  assert.deepEqual(worker.posted.slice(3).map(message => [message.type, message.id, message.result]), [
    ['started', 9, undefined],
    [undefined, 9, 'a '],
  ]);
});

test('worker accepts the legacy request without a type or explicit language', async t => {
  const worker = await startWorker(t);
  worker.send({ id: 10, source: 'a // b' });
  await worker.idle();
  assert.deepEqual(worker.posted, [
    { id: 10, source: 'a // b', language: undefined, result: 'a ' },
  ]);
});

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

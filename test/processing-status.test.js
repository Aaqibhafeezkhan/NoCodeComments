import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('the polite status region is separate from changing statistics', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const status = html.match(/<span [^>]*id="processingStatus"[^>]*>/)?.[0];
  assert.ok(status);
  assert.match(status, /role="status"/);
  assert.match(status, /aria-live="polite"/);
  assert.doesNotMatch(status, /\s(?:aria-hidden|hidden|tabindex)\b/);
  const stats = html.match(/<span [^>]*id="stats"[^>]*>/)?.[0];
  assert.ok(stats);
  assert.doesNotMatch(stats, /aria-live|role="status"/);
});

test('processing announcements skip typing and stale worker results', async t => {
  const elements = new Map();
  function select(selector) {
    if (selector === '.snippet-grid') return null;
    if (!elements.has(selector)) {
      elements.set(selector, Object.assign(new EventTarget(), {
        value: '', textContent: '', style: {},
        focus() { assert.fail('processing should not move focus'); },
      }));
    }
    return elements.get(selector);
  }

  let worker;
  class Worker extends EventTarget {
    sent = [];
    postMessage(message) {
      worker = this;
      this.sent.push(message);
      if (message.type !== 'cancel') this.request = message;
    }
    terminate() { this.terminated = true; }
    answer(data) { this.dispatchEvent(new MessageEvent('message', { data })); }
    finish(result, { id, source, language } = this.request) {
      this.answer({ id, source, language, result });
    }
  }

  const browser = {
    document: { querySelector: select },
    localStorage: { getItem() {}, setItem() {} },
    window: { Worker }, Worker,
  };
  for (const [key, value] of Object.entries(browser)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }

  await import('../app.js');
  select('#languageSelect').value = 'javascript';
  const input = select('#codeInput');
  const stats = select('#stats');
  const status = select('#processingStatus');
  const messages = [];
  Object.defineProperty(status, 'textContent', {
    get: () => messages.at(-1) ?? '',
    set: message => messages.push(message),
  });
  function type(value) {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  type('let x = 1; // note');
  type('let x = 1; // notes');
  assert.match(stats.textContent, /chars removed/);
  assert.deepEqual(messages, []);

  const large = ' '.repeat(1_000_000);
  type(large);
  assert.equal(status.textContent, 'Processing large file…');
  assert.equal(stats.textContent, status.textContent);
  const stale = worker.request;
  type(large + 'x');
  worker.finish('', stale);
  assert.equal(status.textContent, 'Processing large file…');
  worker.finish('x');
  assert.deepEqual(messages, ['Processing large file…', 'Processing complete.']);
  assert.match(stats.textContent, /chars removed/);

  type(large);
  const cancelled = worker.request;
  type('let y;');
  worker.finish('stale', cancelled);
  assert.equal(status.textContent, '');
  assert.equal(select('#outputCode').value, 'let y;');

  // A request that still waits is cancelled, and its worker is used again.
  const first = worker;
  type(large);
  const waiting = worker.request;
  type(large + 'y');
  assert.equal(worker, first);
  assert.ok(!first.terminated);
  assert.deepEqual(first.sent.slice(-2).map(({ type, id }) => ({ type, id })), [
    { type: 'cancel', id: waiting.id },
    { type: 'strip', id: waiting.id + 1 },
  ]);
  first.answer({ type: 'cancelled', id: waiting.id });
  // A scan that runs ends with its worker.
  first.answer({ type: 'started', id: waiting.id + 1 });
  type(large + 'z');
  assert.ok(first.terminated);
  assert.notEqual(worker, first);
  worker.finish('z');
  assert.equal(select('#outputCode').value, 'z');
  // Nothing is left to cancel once the answer is in.
  type('let z;');
  assert.equal(worker.sent.length, 1);

  type(large);
  Object.defineProperty(select('#outputCode'), 'value', {
    set() { throw new Error('test failure'); },
  });
  worker.dispatchEvent(new Event('error'));
  assert.equal(status.textContent, 'Processing failed: test failure. Your input is still available.');
  assert.equal(stats.textContent, status.textContent);
  assert.equal(input.value, large);
});

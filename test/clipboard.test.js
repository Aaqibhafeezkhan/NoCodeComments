import test from 'node:test';
import assert from 'node:assert/strict';

test('copy buttons announce failures and only show success after a write', async t => {
  const elements = new Map();
  function select(id) {
    if (id === '.snippet-grid') return null;
    if (!elements.has(id)) elements.set(id, {
      value: '', textContent: '', style: {},
      addEventListener(event, fn) { this[event] = fn; },
    });
    return elements.get(id);
  }
  const browser = {
    document: { querySelector: select }, window: {}, navigator: {},
    localStorage: { getItem() {}, setItem() {} },
  };
  for (const [key, value] of Object.entries(browser)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  await import('../app.js');
  const input = select('#codeInput');
  const output = select('#outputCode');
  const status = select('#processingStatus');
  const from = select('#copyInputButton');
  const to = select('#copyButton');
  from.textContent = to.textContent = 'Copy';
  input.value = 'const answer = 42; // comment';
  output.value = 'const answer = 42;';

  await from.click();
  assert.match(status.textContent, /copy/i);
  assert.equal(from.textContent, 'Copy');
  status.textContent = '';
  navigator.clipboard = { async writeText() { throw new Error('Denied'); } };
  await to.click();
  assert.match(status.textContent, /copy/i);
  assert.equal(to.textContent, 'Copy');
  assert.equal(input.value, 'const answer = 42; // comment');
  assert.equal(output.value, 'const answer = 42;');

  let copied;
  navigator.clipboard.writeText = async value => { copied = value; };
  const pending = to.click();
  assert.equal(to.textContent, 'Copy');
  await pending;
  assert.equal(copied, output.value);
  assert.equal(to.textContent, 'Copied');
  assert.equal(status.textContent, '');
});

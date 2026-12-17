import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';

test('picker and drop reject binary content without replacing the editors', async (t) => {
  const elements = new Map();
  function querySelector(id) {
    if (id === '.snippet-grid') return null;
    if (!elements.has(id)) elements.set(id, {
      value: '', style: {}, classList: { remove() {} },
      addEventListener(event, fn) { this[event] = fn; },
    });
    return elements.get(id);
  }
  const globals = { document: { querySelector }, window: {}, localStorage: { getItem() {}, setItem() {} } };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  await import('../app.js');
  const input = querySelector('#codeInput');
  const output = querySelector('#outputCode');
  const source = 'print("olá") # comment';
  querySelector('#fileInput').change({ target: { files: [new File([source], 'demo.py')] } });
  await setImmediate();
  assert.equal(input.value, source);
  assert.equal(querySelector('#languageSelect').value, 'python');
  assert.equal(output.value.trim(), 'print("olá")');
  const previous = output.value;
  const files = [new File(['bad\0data'], 'bad.js')];
  for (const send of [
    () => input.drop({ preventDefault() {}, dataTransfer: { files } }),
    () => querySelector('#fileInput').change({ target: { files } }),
  ]) {
    querySelector('#stats').textContent = '';
    send();
    await setImmediate();
    assert.match(querySelector('#stats').textContent, /Binary file rejected/);
    assert.equal(input.value, source);
    assert.equal(output.value, previous);
    assert.equal(querySelector('#fileName').textContent, 'demo.py');
  }
});

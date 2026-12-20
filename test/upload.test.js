import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';

test('picker reloads the same file and both upload paths reject binary input', async (t) => {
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
  const picker = querySelector('#fileInput');
  let selectionValue = '';
  Object.defineProperty(picker, 'value', {
    get() { return selectionValue; },
    set(value) {
      selectionValue = value;
      if (value === '') this.files = [];
    },
  });
  function chooseFile(file) {
    // A browser only emits change if the picker selection differs.
    const selection = 'fakepath/' + file.name;
    if (picker.value === selection) return;
    picker.value = selection;
    picker.files = [file];
    picker.change({ target: picker });
  }
  let source = 'print("olá") # comment';
  chooseFile(new File([source], 'demo.py'));
  await setImmediate();
  assert.equal(input.value, source);
  assert.equal(querySelector('#languageSelect').value, 'python');
  assert.equal(output.value.trim(), 'print("olá")');
  source = 'print("updated") # another comment';
  chooseFile(new File([source], 'demo.py'));
  await setImmediate();
  assert.equal(input.value, source);
  assert.equal(output.value.trim(), 'print("updated")');
  assert.equal(picker.value, '', 'the file selection is cleared while the loaded file remains visible');

  source = '\uFEFFprint("café") # comment';
  chooseFile(new File([source], 'demo.py'));
  await setImmediate();
  assert.equal(input.value, source);
  assert.ok(output.value.startsWith('\uFEFF'));

  const previous = output.value;
  chooseFile(new File([Uint8Array.of(0xc3, 0x28)], 'broken.js'));
  await setImmediate();
  assert.match(querySelector('#stats').textContent, /UTF-8.*broken\.js/);
  assert.equal(input.value, source);
  assert.equal(output.value, previous);
  assert.equal(querySelector('#fileName').textContent, 'demo.py');
  assert.equal(querySelector('#languageSelect').value, 'python');

  const files = [new File(['bad\0data'], 'bad.js')];
  for (const send of [
    () => input.drop({ preventDefault() {}, dataTransfer: { files } }),
    () => chooseFile(files[0]),
  ]) {
    querySelector('#stats').textContent = '';
    send();
    await setImmediate();
    assert.match(querySelector('#stats').textContent, /Binary file rejected/);
    assert.equal(input.value, source);
    assert.equal(output.value, previous);
    assert.equal(querySelector('#fileName').textContent, 'demo.py');
  }

  chooseFile(new File(['URL=https://example.test/#intro # remove'], '.env.local'));
  await setImmediate();
  assert.equal(querySelector('#languageSelect').value, 'dotenv');
  assert.equal(output.value.trim(), 'URL=https://example.test/#intro');
});

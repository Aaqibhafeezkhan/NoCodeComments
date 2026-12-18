import test from 'node:test';
import assert from 'node:assert/strict';

function createElement(initial = {}) {
  const listeners = new Map();
  const classes = new Set();
  return {
    value: '',
    textContent: '',
    innerHTML: '',
    checked: false,
    style: {},
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      toggle: (c) => (classes.has(c) ? (classes.delete(c), false) : (classes.add(c), true)),
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatch(type, event = {}) {
      for (const fn of listeners.get(type) || []) fn(event);
    },
    focus() {},
    click() {
      this.dispatch('click');
    },
    ...initial,
  };
}

async function mountApp() {
  const elements = {
    '#codeInput': createElement(),
    '#outputCode': createElement(),
    '#languageSelect': createElement({ value: 'javascript' }),
    '#fileInput': createElement(),
    '#fileName': createElement({ textContent: 'No file selected' }),
    '#stats': createElement(),
    '#processingStatus': createElement(),
    '#trimWhitespace': createElement({ checked: false }),
    '#wrapText': createElement({ checked: true }),
    '#copyInputButton': createElement({ textContent: 'Copy input' }),
    '#copyButton': createElement({ textContent: 'Copy output' }),
    '#downloadButton': createElement(),
    '#swapButton': createElement(),
    '#clearButton': createElement(),
    '#themeButton': createElement({ textContent: 'Dark mode' }),
    '#sampleButton': createElement(),
    '#uploadButton': createElement(),
  };

  const storage = new Map();
  globalThis.window = {};
  globalThis.localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
  };
  globalThis.document = {
    body: createElement(),
    querySelector: (sel) => elements[sel] || null,
  };

  await import(`../app.js?swap-test=${Date.now()}-${Math.random()}`);
  return elements;
}

test('swap preserves exact input and output values for both toolbar click and Ctrl+Shift+S', async () => {
  const els = await mountApp();
  const source = 'const value = 1; // note  \r\nconst next = 2;\r\n';

  els['#languageSelect'].value = 'javascript';
  els['#codeInput'].value = source;
  els['#codeInput'].dispatch('input');

  const processed = els['#outputCode'].value;
  assert.notEqual(processed, source);
  assert.equal(processed, 'const value = 1; \r\nconst next = 2;\r\n');

  // Swap must also clear a stale background-processing announcement.
  els['#processingStatus'].textContent = 'Processing large file…';

  // Toolbar Swap button preserves both values verbatim without re-stripping
  els['#swapButton'].click();
  assert.equal(els['#processingStatus'].textContent, '');
  assert.equal(els['#codeInput'].value, processed);
  assert.equal(els['#outputCode'].value, source);

  // Keyboard shortcut Ctrl+Shift+S uses the same swap behavior
  let prevented = false;
  els['#codeInput'].dispatch('keydown', {
    ctrlKey: true,
    shiftKey: true,
    key: 'S',
    preventDefault() { prevented = true; },
  });
  assert.equal(prevented, true);
  assert.equal(els['#codeInput'].value, source);
  assert.equal(els['#outputCode'].value, processed);

  // Normal typing and explicit Ctrl+Enter processing remain unchanged
  els['#codeInput'].value = 'const x = 42; /* comment */';
  els['#codeInput'].dispatch('input');
  assert.equal(els['#outputCode'].value, 'const x = 42; ');

  els['#outputCode'].value = 'stale';
  els['#codeInput'].dispatch('keydown', { ctrlKey: true, key: 'Enter' });
  assert.equal(els['#outputCode'].value, 'const x = 42; ');
});

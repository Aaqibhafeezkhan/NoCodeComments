import test from 'node:test';
import assert from 'node:assert/strict';

async function start(t, storage) {
  const elements = new Map();
  function select(id) {
    if (id === '.snippet-grid') return null;
    if (!elements.has(id)) elements.set(id, {
      value: '', style: {}, addEventListener(event, fn) { this[event] = fn; },
    });
    return elements.get(id);
  }

  const classes = new Set();
  const classList = {
    add(name) { classes.add(name); },
    toggle(name) {
      if (!classes.delete(name)) classes.add(name);
      return classes.has(name);
    },
  };
  const globals = { document: { querySelector: select, body: { classList } }, window: {}, localStorage: storage };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  select('#codeInput').value = 'let x = 1; // comment';
  select('#languageSelect').value = 'javascript';
  await import('../app.js?' + encodeURIComponent(t.name));
  return { select, classes };
}

test('blocked storage leaves initial processing and preferences usable', async t => {
  const blocked = () => { throw new Error('Storage disabled'); };
  const { select, classes } = await start(t, { getItem: blocked, setItem: blocked });
  assert.equal(select('#outputCode').value.trim(), 'let x = 1;');
  assert.equal(classes.has('dark'), false);
  assert.equal(select('#wrapText').checked, true);
  select('#themeButton').click();
  assert.ok(classes.has('dark'));
  select('#wrapText').checked = false;
  select('#wrapText').change();
  assert.equal(select('#codeInput').style.whiteSpace, 'pre');
  assert.equal(select('#outputCode').style.whiteSpace, 'pre');
});

test('working storage restores and saves both preferences', async t => {
  const values = new Map([['ncc-theme', 'dark'], ['ncc-wrap', 'false']]);
  const { select, classes } = await start(t, {
    getItem: key => values.get(key),
    setItem: (key, value) => values.set(key, value),
  });
  assert.ok(classes.has('dark'));
  assert.equal(select('#wrapText').checked, false);
  select('#themeButton').click();
  select('#wrapText').checked = true;
  select('#wrapText').change();
  assert.equal(values.get('ncc-theme'), 'light');
  assert.equal(values.get('ncc-wrap'), 'true');
});

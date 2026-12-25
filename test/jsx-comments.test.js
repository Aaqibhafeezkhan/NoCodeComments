import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

test('jsx removes comment containers between tags and beside text children', () => {
  const exported = 'export default <div>{/* note */}Hello</div>;';
  assert.equal(
    stripComments(exported, 'jsx'),
    'export default <div>Hello</div>;',
  );

  const cases = [
    [
      '<div>\n  {/* layout note */}\n  <p>Hello</p>\n</div>',
      '<div>\n  \n  <p>Hello</p>\n</div>',
    ],
    [
      '<div>Hello {/* inline note */}<span>world</span></div>',
      '<div>Hello <span>world</span></div>',
    ],
    [
      '<div>{/* leading note */}Hello</div>',
      '<div>Hello</div>',
    ],
    [
      '<div>before {/* first */} middle {/* second */} after</div>',
      '<div>before  middle  after</div>',
    ],
  ];

  for (const [input, expected] of cases) {
    const stripped = stripComments(input, 'jsx');
    assert.equal(stripped, expected);
    assert.doesNotMatch(stripped, /\{\s*\}/);
  }
});

test('tsx removes comment containers beside text while preserving line breaks', () => {
  const input = '<section>Before {/*\n  note\n*/}After</section>';
  const stripped = stripComments(input, 'tsx');

  assert.equal(stripped, '<section>Before \n\nAfter</section>');
  assert.doesNotMatch(stripped, /\{\s*\}/);
});

test('jsx keeps real expressions and object-literal braces', () => {
  const expressions = '<div>{user.name}{condition ? <A /> : <B />}</div>';
  assert.equal(stripComments(expressions, 'jsx'), expressions);

  const nestedJsx = '<div>{condition && <span>{/* note */}content</span>}</div>';
  assert.equal(
    stripComments(nestedJsx, 'jsx'),
    '<div>{condition && <span>content</span>}</div>',
  );

  const objectExpression = '<div>{{ /* object note */ value: 1 }}</div>';
  assert.equal(
    stripComments(objectExpression, 'jsx'),
    '<div>{{  value: 1 }}</div>',
  );

  const nestedObjectExpression =
    '<div>{<span>{({ foo: {/* object note */} })}</span>}</div>';
  assert.equal(
    stripComments(nestedObjectExpression, 'jsx'),
    '<div>{<span>{({ foo: {} })}</span>}</div>',
  );
});

test('typescript generic arrow functions do not enter JSX mode', () => {
  const cases = [
    'const identity = <T extends unknown>(value: T) => value; const item = {/* note */};',
    'const identity = <T extends Record<string, unknown>>(value: T) => value; const item = {/* note */};',
  ];

  for (const input of cases) {
    const expected = input.replace('{/* note */}', '{}');
    assert.equal(stripComments(input, 'typescript'), expected);
  }
});

test('javascript and typescript object literals keep their braces', () => {
  assert.equal(stripComments('const x = {/* note */};', 'javascript'), 'const x = {};');
  assert.equal(
    stripComments('function f() { return {/* note */}; }', 'typescript'),
    'function f() { return {}; }',
  );
});
test('jsx closing-tag slashes are not treated as regular-expression starts', () => {
  const input = '<div><span>one</span><span>two</span></div>';
  assert.equal(stripComments(input, 'jsx'), input);
});

test('regular expressions inside JSX expressions remain protected', () => {
  const input = '<div>{/\\/\\* keep \\*\\//.test(value) ? "yes" : "no"}</div>';
  assert.equal(stripComments(input, 'jsx'), input);
});

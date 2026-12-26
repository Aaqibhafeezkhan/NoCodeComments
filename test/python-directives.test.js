import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

const python = code => stripComments(code, 'python');

const directives = [
  '# type: ignore', '# type: ignore[assignment]', '# type:ignore[arg-type, attr-defined]', '# noqa', '#noqa', '# NOQA:E501',
  '# noqa: E501, W291', '# noqa: PLR0913 S101', '# ruff: noqa', '# ruff: noqa: F401', '# flake8: noqa', '# pragma: no cover',
  '# pragma: no branch', '# fmt: off', '# fmt: on', '# fmt: skip',
];

test('keeps standalone and trailing directives exactly', () => {
  for (const directive of directives) {
    for (const code of [directive, `${directive}\nx = 1\n`, `if a:\n    x = f(b)  ${directive}\r\n`]) {
      assert.equal(python(code), code);
    }
  }
});

test('keeps several directives on one line', () => {
  const code = 'import a  # type: ignore[import]  # noqa: F401 # pragma: no cover\n';
  assert.equal(python(code), code);
});

test('removes the other text of a comment that holds a directive', () => {
  assert.equal(python('x = 1  # noqa: E501 because the URL is long\n'), 'x = 1  # noqa: E501\n');
  assert.equal(python('x = 1  # the stub is wrong  # type: ignore[misc] # see 12\n'), 'x = 1  # type: ignore[misc]\n');
  assert.equal(python('x = 1  # type: ignore # why # noqa: E501\n'), 'x = 1  # type: ignore  # noqa: E501\n');
  assert.equal(python('if a:  # pragma: no cover - Windows only\n'), 'if a:  # pragma: no cover\n');
});

test('removes ordinary comments with similar words', () => {
  for (const comment of [
    '# type: int', '# type: ignored', '# the type: ignore comment', '# noqa-like', '# noqa_all', '# add noqa here', '# pragma: once',
    '# pragma: no coverage', '# fmt: off for this table', '# fmt: offline', '# format: off', '#', '#!/usr/bin/env python',
  ]) assert.equal(python(`x = 1  ${comment}\ny = 2\n`), 'x = 1  \ny = 2\n', comment);
});

test('ordinary comments next to directives go, strings stay', () => {
  assert.equal(
    python('# Table\n# fmt: off\nm = [1,  # one\n     2]\n# fmt: on\ns = "# keep"  # noqa: Q000\nd = """\n# noqa text\n"""  # doc\n'),
    '\n# fmt: off\nm = [1,  \n     2]\n# fmt: on\ns = "# keep"  # noqa: Q000\nd = """\n# noqa text\n"""  \n',
  );
});

test('other languages with # comments do not keep them', () => {
  assert.equal(stripComments('x = 1 # noqa\n', 'ruby'), 'x = 1 \n');
});

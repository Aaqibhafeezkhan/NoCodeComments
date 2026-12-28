import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { detectLanguageByFilename } from '../src/languages.js';
import { stripComments } from '../src/comment-stripper.js';

const cli = join(process.cwd(), 'bin/nocodecomments.js');

test('Markdown filenames resolve to the Markdown profile', () => {
  for (const name of ['README.md', 'docs/guide.markdown', 'notes.MDOWN', 'page.Md']) {
    assert.equal(detectLanguageByFilename(name), 'markdown', name);
  }
  assert.equal(detectLanguageByFilename('unknown.md.xyz'), 'generic');
});

test('CLI lists the Markdown profile and detects .md files without --language', async () => {
  const listed = spawnSync(process.execPath, [cli, '--list-languages'], { encoding: 'utf8' });
  assert.equal(listed.status, 0, listed.stderr);
  assert.ok(
    listed.stdout.split('\n').includes('markdown\tMarkdown\t.md, .markdown, .mdown'),
    listed.stdout,
  );

  const root = await mkdtemp(join(tmpdir(), 'nocodecomments-md-'));
  try {
    await writeFile(join(root, 'notes.md'), '# Title\n\n<!-- remove -->\nKeep `<!-- inline -->` here.\n');
    const result = spawnSync(process.execPath, [cli, 'notes.md'], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      await readFile(join(root, 'notes.stripped.md'), 'utf8'),
      '# Title\n\n\nKeep `<!-- inline -->` here.\n',
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('Markdown strips HTML comments from prose and keeps line breaks', () => {
  const source = '# Title\r\n\r\n<!-- one\r\ntwo -->\r\nText <!-- inline --> end\r\n';
  assert.equal(stripComments(source, 'markdown'), '# Title\r\n\r\n\r\n\r\nText  end\r\n');
});

test('Markdown preserves HTML comments inside inline code spans', () => {
  const single = 'Use `<!-- keep -->` here\n<!-- remove -->\n';
  assert.equal(stripComments(single, 'markdown'), 'Use `<!-- keep -->` here\n\n');

  const double = 'Use `` `<!-- keep -->` and <!-- keep --> `` here\n';
  assert.equal(stripComments(double, 'markdown'), double);

  const unmatched = 'A lone ` tick does not protect <!-- remove -->\n';
  assert.equal(stripComments(unmatched, 'markdown'), 'A lone ` tick does not protect \n');
});

test('Markdown preserves backtick fenced code blocks byte for byte', () => {
  const source = [
    '# Title',
    '',
    '```html',
    '<!-- keep -->',
    '<div># not a heading</div>',
    '```',
    '',
    'End <!-- remove -->',
    '',
  ].join('\n');
  const expected = source.replace('<!-- remove -->', '');
  assert.equal(stripComments(source, 'markdown'), expected);

  const indented = '  ```\n<!-- keep -->\n  ```\n<!-- remove -->\n';
  assert.equal(stripComments(indented, 'markdown'), '  ```\n<!-- keep -->\n  ```\n\n');

  const unclosed = '```\n<!-- keep -->\ntext\n';
  assert.equal(stripComments(unclosed, 'markdown'), unclosed);
});

test('Markdown fences close only on at least as many matching markers', () => {
  const source = '~~~~\n```\n<!-- keep -->\n```\n~~~~\n<!-- remove -->\n';
  assert.equal(stripComments(source, 'markdown'), '~~~~\n```\n<!-- keep -->\n```\n~~~~\n\n');

  const tilde = '~~~js\n// keep\n<!-- keep -->\n~~~\n<!-- remove -->\n';
  assert.equal(stripComments(tilde, 'markdown'), '~~~js\n// keep\n<!-- keep -->\n~~~\n\n');
});

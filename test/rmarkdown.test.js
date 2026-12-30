import test from 'node:test';
import assert from 'node:assert/strict';
import { detectLanguageByFilename } from '../src/languages.js';
import { stripComments } from '../src/comment-stripper.js';

const fence = String.fromCharCode(96).repeat(3);
const tick = String.fromCharCode(96);

test('R Markdown filenames resolve separately from R source files', () => {
  assert.equal(detectLanguageByFilename('report.Rmd'), 'rmarkdown');
  assert.equal(detectLanguageByFilename('report.r'), 'r');
  assert.equal(detectLanguageByFilename('reports/summary.RMD'), 'rmarkdown');
});

test('R Markdown preserves YAML, prose, headings, lists and inline code while stripping only R chunks', () => {
  const source = [
    '---',
    'title: "# Keep YAML"',
    'output: html_document',
    '---',
    '# Heading',
    '',
    '- List item with ' + tick + '# inline code' + tick,
    '',
    fence + '{r setup, include=FALSE}',
    '# remove this R comment',
    'message <- "# keep inside a string" # remove trailing comment',
    'name <- ' + tick + '# not a comment' + tick + ' # remove backtick trailing comment',
    fence,
    '',
    fence + '{python}',
    '# keep Python comment',
    'print("# keep Python string")',
    fence,
    '',
    '~~~{r}',
    'answer <- 42 # remove this comment',
    '~~~',
    '',
  ].join('\n');
  const expected = [
    '---',
    'title: "# Keep YAML"',
    'output: html_document',
    '---',
    '# Heading',
    '',
    '- List item with ' + tick + '# inline code' + tick,
    '',
    fence + '{r setup, include=FALSE}',
    '',
    'message <- "# keep inside a string" ',
    'name <- ' + tick + '# not a comment' + tick + ' ',
    fence,
    '',
    fence + '{python}',
    '# keep Python comment',
    'print("# keep Python string")',
    fence,
    '',
    '~~~{r}',
    'answer <- 42 ',
    '~~~',
    '',
  ].join('\n');
  assert.equal(stripComments(source, 'rmarkdown'), expected);
  assert.equal(stripComments(source, 'rmd'), expected);
});

test('R Markdown leaves unterminated chunks untouched', () => {
  const source = '# Intro\n\n' + fence + '{r}\nvalue <- 1 # keep because the chunk is incomplete';
  assert.equal(stripComments(source, 'rmarkdown'), source);
});

test('R Markdown leaves non-R fences and Markdown HTML comments unchanged', () => {
  const source = [
    '<!-- markdown comment -->',
    fence + '{sql}',
    'select 1 -- keep',
    fence,
    fence + 'r',
    '# ordinary Markdown fence, not an executable R chunk',
    fence,
    '',
  ].join('\n');
  assert.equal(stripComments(source, 'rmarkdown'), source);
});

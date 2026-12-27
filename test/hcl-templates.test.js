import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';
import { detectLanguageByFilename, resolveLanguage } from '../src/languages.js';

// Every comment that has to go is written as `# remove`.
const check = (source, name) => assert.equal(stripComments(source, 'hcl'), source.replaceAll('# remove', ''), name);

test('HCL files and language names select the HCL profile', () => {
  for (const name of ['main.tf', 'prod.tfvars', 'main.tofu', '.terraform.lock.hcl', 'web.tftest.hcl', 'image.pkr.hcl']) {
    assert.equal(detectLanguageByFilename(name), 'hcl', name);
  }
  for (const name of ['hcl', 'tf', 'tfvars', 'terraform', 'tofu', 'OpenTofu']) {
    assert.equal(resolveLanguage(name).name, 'HCL/Terraform', name);
  }
});

test('HCL removes all three comment forms', () => {
  const source = '# one\na = 1 // two\n/* "three\n${ */ b = 6 / 2 # four\n';
  assert.equal(stripComments(source, 'terraform'), '\na = 1 \n\n b = 6 / 2 \n');
});

test('HCL keeps comment markers in strings and in the strings of an interpolation', () => {
  for (const value of [
    '"a # b // c /* d */"',
    '"say \\"# hi\\" \\\\"',
    '"${lookup(var.tags, "a#b")}-${var.tags["//c"]}"',
    '"${join("}", ["1", "2"])} # text"',
    '"${{ k = "} # v" }.k} # text"',
    '"${"${"#"}"} # text"',
    '"%{ if true }# yes%{ else }// no%{ endif }"',
    '""',
  ]) check(`a = ${value} # remove\nb = 1 # remove\n`, value);
});

test('HCL does not start an interpolation at $${ or %%{', () => {
  check('a = "$${ # text" # remove\nb = "%%{ # text" # remove\nc = <<X\n$${ "\nX\n# remove\n');
});

test('HCL leaves an interpolation over several lines as it is', () => {
  check('a = "${join(",", [ # first "\n  "a", // second }\n  "b#" /* third " */\n])} # text" # remove\n');
});

test('HCL heredocs keep a script with its comments', () => {
  const body = '#!/bin/bash\n# it\'s "here"\ncurl http://x // text\nEOT-1\n EOT x\n';
  check(`a = <<EOT\n${body}EOT\n# remove\nb = 1 # remove\n`);
  check(`a = <<-EOT\n  ${body}  EOT\n# remove\n`.replaceAll('\n', '\r\n'));
});


test('HCL only permits indentation before a closing marker for <<- heredocs', () => {
  const plain = 'value = <<EOT\\nbody\\n  EOT\\n# remove\\n';
  assert.equal(stripComments(plain, 'hcl'), plain, 'An indented <<EOT marker must not close the heredoc');

  const indented = 'value = <<-EOT\\nbody\\n  EOT\\n# remove\\n';
  assert.equal(stripComments(indented, 'hcl'), 'value = <<-EOT\\nbody\\n  EOT\\n\\n', 'An indented <<-EOT marker closes the heredoc');
});
\ntest('HCL ends a heredoc at its word with spaces around it, also without the dash', () => {
  check('a = <<X_1-a\n# text\n\t X_1-a  \n# remove\n');
});

test('HCL reads interpolations and nested heredocs inside a heredoc', () => {
  check('a = [<<A\n# ${lookup(m, "}\\"#")} ${upper(<<B\n# A\nB\n)} # text\nA\n, "#"] # remove\n');
  // The word does not count inside an interpolation.
  check('a = <<EOT\n${[\nEOT\n]}\n# text\nEOT\n# remove\n');
});

test('HCL keeps the rest when a string, interpolation or heredoc is not closed', () => {
  for (const open of ['"a\n', '"${f(\n', '<<EOT\n', '<<EOT\n${\nEOT\n']) {
    check(`# remove\na = ${open}# text "`, open);
  }
});

test('HCL needs a word and a line break after <<', () => {
  check('a = <<EOT # remove\nb = << # remove\n');
});

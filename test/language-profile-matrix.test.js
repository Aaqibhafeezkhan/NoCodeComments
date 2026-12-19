import test from 'node:test';
import assert from 'node:assert/strict';
import { profiles } from '../src/languages.js';
import { stripComments } from '../src/comment-stripper.js';

test('TOML keeps hashes in quoted keys and values', () => {
  const source = "# section\r\n\"key#1\" = 'value#2\\' # note\r\n";
  assert.equal(stripComments(source, 'toml'), "\r\n\"key#1\" = 'value#2\\' \r\n");
});

test('every registered language profile has a representative delimiter regression',()=>{
  for(const [id,profile] of Object.entries(profiles)) {
    const marker=profile.line.find(value=>value!=="'")||profile.keywordLine?.[0];
    if(marker) {
      const keyword=marker==='REM';
      const source=keyword?'before\nREM fixture\nafter = "https://example.test//keep"':`before ${marker} fixture\nafter = "https://example.test//keep"`;
      const expected=keyword?'before\n\nafter = "https://example.test//keep"':'before \nafter = "https://example.test//keep"';
      assert.equal(stripComments(source,id),expected,`Unexpected line-comment behavior for ${profile.name}`);
      continue;
    }
    const block=profile.block[0];
    assert.ok(block,`No comment delimiter available for ${profile.name}`);
    const source=`before ${block[0]} fixture ${block[1]} after`;
    assert.equal(stripComments(source,id),'before  after',`Unexpected block-comment behavior for ${profile.name}`);
  }
});

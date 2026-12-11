import test from 'node:test';
import assert from 'node:assert/strict';
import { profiles } from '../src/languages.js';
import { stripComments } from '../src/comment-stripper.js';
for (const [id, profile] of Object.entries(profiles)) {
  if (id === 'generic') continue;
  test('registered profile removes a representative comment: ' + id, () => {
    const marker = profile.line[0];
    if (marker) {
      const input = '"keep ' + marker + ' inside" ' + marker + ' remove\nconst value = 1';
      const output = stripComments(input, id);
      assert.ok(output.includes('"keep ' + marker + ' inside"'), output);
      assert.ok(!output.includes(' remove'), output);
    } else {
      const pair = profile.block[0];
      assert.ok(pair, 'Expected at least one registered comment delimiter');
      const input = '"keep ' + pair[0] + ' inside" ' + pair[0] + ' remove ' + pair[1] + '\nconst value = 1';
      const output = stripComments(input, id);
      assert.ok(output.includes('"keep ' + pair[0] + ' inside"'), output);
      assert.ok(!output.includes(' remove '), output);
    }
  });
}

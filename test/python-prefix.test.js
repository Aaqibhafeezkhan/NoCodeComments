import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

const cases = [
  ['r', String.raw`value = r"# keep" # remove`, String.raw`value = r"# keep" `],
  ['b', String.raw`value = b"# keep" # remove`, String.raw`value = b"# keep" `],
  ['u', String.raw`value = u"# keep" # remove`, String.raw`value = u"# keep" `],
  ['f', String.raw`value = f"# keep {name}" # remove`, String.raw`value = f"# keep {name}" `],
  ['rf', String.raw`value = rf"# keep {name}" # remove`, String.raw`value = rf"# keep {name}" `],
  ['fr', String.raw`value = fr"# keep {name}" # remove`, String.raw`value = fr"# keep {name}" `],
  ['triple raw', String.raw`value = r"""# keep""" # remove`, String.raw`value = r"""# keep""" `],
  ['triple bytes', String.raw`value = b'''# keep''' # remove`, String.raw`value = b'''# keep''' `],
];
for (const [label,input,expected] of cases) test(`Python ${label} prefixed strings are preserved`,()=>assert.equal(stripComments(input,'python'),expected));
test('Python comments outside prefixed strings are still removed',()=>{
  assert.equal(stripComments('value = rf"# keep {name}" # remove\nnext = 1 # remove','python'),'value = rf"# keep {name}" \nnext = 1 ');
});

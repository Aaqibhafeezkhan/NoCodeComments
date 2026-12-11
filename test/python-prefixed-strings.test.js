import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

const examples = [
  ['r"# raw" # remove', 'r"# raw" '],
  ["R'# raw single' # remove", "R'# raw single' "],
  ['b"# bytes" # remove', 'b"# bytes" '],
  ["B'# bytes single' # remove", "B'# bytes single' "],
  ['u"# unicode" # remove', 'u"# unicode" '],
  ["U'# unicode single' # remove", "U'# unicode single' "],
  ['f"# formatted {value}" # remove', 'f"# formatted {value}" '],
  ["F'# formatted {value}' # remove", "F'# formatted {value}' "],
  ['rf"# raw formatted {value}" # remove', 'rf"# raw formatted {value}" '],
  ["fr'# formatted raw {value}' # remove", "fr'# formatted raw {value}' "],
  ['rb"# raw bytes" # remove', 'rb"# raw bytes" '],
  ["br'# bytes raw' # remove", "br'# bytes raw' "],
  ['value = r"""# triple raw\nstill literal # text\n""" # trailing', 'value = r"""# triple raw\nstill literal # text\n""" '],
  ['value = f"""# triple formatted {name}\n# still literal\n""" # trailing', 'value = f"""# triple formatted {name}\n# still literal\n""" '],
  ["value = rf'''# raw formatted\n{value} # literal text\n''' # trailing", "value = rf'''# raw formatted\n{value} # literal text\n''' "]
];
for (const [source, expected] of examples) {
  test('Python prefixed string literal is protected: ' + source.slice(0, 14), () => {
    assert.equal(stripComments(source, 'python'), expected);
  });
}

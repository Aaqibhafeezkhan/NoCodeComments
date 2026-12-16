import test from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '../src/comment-stripper.js';

test('Shell preserves quoted heredocs and strips comments on the command and after the terminator', () => {
  const body = "\n# Keep this line\n// It's literal text\n$(echo '# keep')\nEOF\n\necho done ";
  const command = "cat <<'EOF' ";
  assert.equal(stripComments(command + '# remove' + body + '# remove', 'shell'), command + body);
});

test('Shell requires a whole matching line and preserves mixed line endings', () => {
  const source = 'cat << END.txt\r\nEND.txt \r# keep\r\n\tEND.txt\n# keep\nend.txt\rEND.txt\recho ok ';
  assert.equal(stripComments(source + '# remove', 'sh'), source);
});

test('Shell <<- ignores only leading tabs when matching and keeps the original indentation', () => {
  const source = 'cat <<- "END FILE"\n\t# keep\n END FILE\n\t# keep\n\t\tEND FILE\n';
  assert.equal(stripComments(source + '# remove', 'shell'), source);
});

test('Shell reads multiple heredocs in order after a continued command', () => {
  const source = "cat 3<<\\A \\\n  4<<B'2' >out\nB2\n# keep\nA\n# keep\nB2\necho ok ";
  assert.equal(stripComments(source + '# remove', 'bash'), source);
});

test('Shell preserves an unterminated heredoc through end of input', () => {
  const source = 'cat <<END\n# keep\nEND # still data\n# keep';
  assert.equal(stripComments('# remove\n' + source, 'shell'), '\n' + source);
});

test('Shell ignores quoted operators, here-strings, comments and arithmetic shifts', () => {
  const source = 'echo "<<EOF" # <<OTHER\ncat <<<word # remove\necho $((1 << 2)) # remove\n# remove';
  assert.equal(stripComments(source, 'shell'), 'echo "<<EOF" \ncat <<<word \necho $((1 << 2)) \n');
});

test('a shift in a different profile does not start a shell heredoc', () => {
  assert.equal(stripComments('x = y << z\n# remove', 'python'), 'x = y << z\n');
});

test('only an unquoted heredoc joins continued lines when checking for the terminator', () => {
  const source = "cat <<END\ntext\\\nEND\n# keep\nEN\\\nD\n# remove\ncat <<'END'\ntext\\\nEND\n# remove";
  assert.equal(stripComments(source, 'shell'), source.replaceAll('# remove', ''));
});

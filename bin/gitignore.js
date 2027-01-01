// Match path components separated by **, or characters separated by * within
// one component. Only the most recent wildcard needs to be retried.
function matches(tokens, values) {
  let index = 0, cursor = 0, star = -1, retry = 0;
  while (cursor < values.length) {
    if (tokens[index] === '*') {
      star = index++;
      retry = cursor;
    } else if (tokens[index]?.(values[cursor])) {
      index++;
      cursor++;
    } else if (star !== -1) {
      index = star + 1;
      cursor = ++retry;
    } else {
      return false;
    }
  }
  while (tokens[index] === '*') index++;
  return index === tokens.length;
}

function matchesPath(tokens, values) {
  const memo = new Map();

  function visit(tokenIndex, valueIndex) {
    const key = tokenIndex + ":" + valueIndex;
    if (memo.has(key)) return memo.get(key);

    let matched;
    if (tokenIndex === tokens.length) {
      matched = valueIndex === values.length;
    } else if (tokens[tokenIndex] === "**") {
      if (tokenIndex === tokens.length - 1) {
        matched = valueIndex < values.length;
      } else {
        matched = visit(tokenIndex + 1, valueIndex)
          || (valueIndex < values.length && visit(tokenIndex, valueIndex + 1));
      }
    } else {
      matched = valueIndex < values.length
        && tokens[tokenIndex](values[valueIndex])
        && visit(tokenIndex + 1, valueIndex + 1);
    }

    memo.set(key, matched);
    return matched;
  }

  return visit(0, 0);
}

function component(pattern) {
  const tokens = [];
  for (const [part] of pattern.matchAll(/\\.|\\$|\*+|\?|\[(?:[!^]?\])?(?:\\.|[^\]\\])+\]|./gu)) {
    if (part.startsWith('*')) tokens.push('*');
    else if (part === '?') tokens.push(() => true);
    else if (part.startsWith('[') && part.length > 1) {
      let range;
      try {
        range = new RegExp(part.replace(/^\[!/, '[^'), 'u');
      } catch {
        return () => false;
      }
      tokens.push(char => range.test(char));
    } else {
      const literal = part.replace(/^\\/,'');
      tokens.push(char => char === literal);
    }
  }
  return name => matches(tokens, Array.from(name));
}

export function gitignoreRules(file, text) {
  const rules = [];
  const offset = file.length - '.gitignore'.length;
  for (let line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    line = line.replace(/(?<!\\) +$/, '');
    if (!line || line.startsWith('#')) continue;
    const negate = line.startsWith('!');
    if (negate) line = line.slice(1);
    const directory = line.endsWith('/');
    if (directory) line = line.slice(0, -1);
    if (!line) continue;
    // A slash at the start or in the middle anchors the rule to this file.
    const anchored = line.includes('/');
    const parts = line.replace(/^\//, '').split('/');
    const tokens = parts.map(part => part === '**' ? '**' : component(part));
    rules.push({ file, offset, negate, directory, anchored, tokens });
  }
  return rules;
}

export function ignoredByGit(path, isDirectory, rules) {
  for (let i = rules.length - 1; i >= 0; i--) {
    const rule = rules[i];
    if (rule.directory && !isDirectory) continue;
    const name = rule.anchored ? path.slice(rule.offset) : path.slice(path.lastIndexOf('/') + 1);
    if (matchesPath(rule.tokens, name.split('/'))) return rule.negate ? null : rule.file;
  }
  return null;
}

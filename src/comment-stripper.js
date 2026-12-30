import { profiles, resolveLanguage } from './languages.js';

function isIdentifierChar(char){return Boolean(char)&&/[\w$]/.test(char);}
function previousSignificant(source,index){let i=index-1;while(i>=0&&/\s/.test(source[i]))i-=1;return i>=0?source[i]:'';}

function isControlFlowCloseParen(source,index){let depth=0,openIndex=-1;for(let i=index-1;i>=0;i--){if(source[i]===')')depth++;else if(source[i]==='('){depth--;if(depth===0){openIndex=i;break;}}}if(openIndex===-1)return false;let end=openIndex-1;while(end>=0&&/\s/.test(source[end]))end--;let start=end;while(start>=0&&/[\w$]/.test(source[start]))start--;if(start>=0&&/[.?]/.test(source[start]))return false;return ['if','while','for','with','switch','catch'].includes(source.slice(start+1,end+1));}

function looksLikeRegexStart(source,index){const previous=previousSignificant(source,index);if(!previous)return true;let previousIndex=index-1;while(previousIndex>=0&&/\s/.test(source[previousIndex]))previousIndex--;if((source[previousIndex]==='+'&&source[previousIndex-1]==='+')||(source[previousIndex]==='-'&&source[previousIndex-1]==='-'))return false;if(previous===')'&&isControlFlowCloseParen(source,index))return true;let end=index-1;while(end>=0&&/\s/.test(source[end]))end--;let start=end;while(start>=0&&/[\w$]/.test(source[start]))start--;const previousToken=source.slice(start+1,end+1);const isMemberProperty=source[start]==='.';if(!isMemberProperty&&['return','throw','case','delete','void','typeof','yield','await','else','do'].includes(previousToken))return true;return /[=(:,[!&|?{};+\-*%^~<>]/.test(previous);}

function keywordCommentStart(source,index,keyword){if(source.slice(index,index+keyword.length).toUpperCase()!==keyword)return false;const before=source[index-1],after=source[index+keyword.length];return!isIdentifierChar(before)&&!isIdentifierChar(after);}
function consumeString(source,start,delimiter){let i=start+delimiter.length;while(i<source.length){if(source.startsWith(delimiter,i))return i+delimiter.length;if(source[i]==='\\')i+=2;else i+=1;}return source.length;}
function consumeNixIndentedString(source,start){
  let i=start+2;
  const literalInterpolation="''"+String.fromCharCode(36)+"{";
  while(i<source.length){
    if(source.startsWith(literalInterpolation,i)){i+=4;continue;}
    if(source.startsWith("'''",i)){i+=3;continue;}
    if(source.startsWith("''\\",i)){i=Math.min(i+4,source.length);continue;}
    if(source.startsWith("''",i))return i+2;
    i+=1;
  }
  return source.length;
}

function consumeDotenvValue(source, start) {
  let i = start;
  while (source[i] === ' ' || source[i] === '\t') i++;
  if (profiles.dotenv.strings.includes(source[i])) return consumeString(source, i, source[i]);

  // Keep embedded hashes (URL fragments) and apostrophes in bare values.
  while (i < source.length && source[i] !== '\r' && source[i] !== '\n') {
    if (source[i] === '#' && /[ \t]/.test(source[i - 1])) break;
    i++;
  }
  return i;
}

function consumeTomlString(source, start) {
  const quote = source[start];
  const multiline = source.startsWith(quote.repeat(3), start);
  let i = start + (multiline ? 3 : 1);
  while (i < source.length) {
    if (!multiline && (source[i] === '\r' || source[i] === '\n')) return source.length;
    if (quote === '"' && source[i] === '\\') {
      if (!multiline && (source[i + 1] === '\r' || source[i + 1] === '\n')) return source.length;
      i += 2;
    } else if (source[i] === quote) {
      if (!multiline) return i + 1;
      const first = i;
      while (source[i] === quote) i++;
      // One or two literal quotes may precede the closing triple.
      if (i - first > 5) return source.length;
      if (i - first >= 3) return i;
    } else {
      i++;
    }
  }
  return source.length;
}

const powerShellHereOpening = /@(["'])[^\S\r\n]*(?:\r\n?|\n)/y;

function consumePowerShellHereString(source, start) {
  powerShellHereOpening.lastIndex = start;
  const opening = powerShellHereOpening.exec(source);
  if (!opening) return start;

  // A matching quote followed by @ ends the literal only in column one.
  const terminator = opening[1] + '@';
  let close = source.indexOf(terminator, powerShellHereOpening.lastIndex);
  while (close !== -1) {
    if (source[close - 1] === '\n' || source[close - 1] === '\r') return close + terminator.length;
    close = source.indexOf(terminator, close + terminator.length);
  }
  return source.length;
}

function consumeJavaTextBlock(source, start) {
  let i = start + 3;
  while (i < source.length) {
    // An escaped quote cannot begin the closing delimiter.
    if (source[i] === '\\') {
      i += 2;
      continue;
    }
    if (source.startsWith('"""', i)) return i + 3;
    i += 1;
  }
  return source.length;
}

function csharpStringOpening(source, start) {
  if (start > 0 && isIdentifierChar(source[start - 1])) return null;

  let i = start;
  let interpolated = false;
  let verbatim = false;
  if (source[i] === '$') {
    interpolated = true;
    i += 1;
    if (source[i] === '@') {
      verbatim = true;
      i += 1;
    }
  } else if (source[i] === '@') {
    verbatim = true;
    i += 1;
    if (source[i] === '$') {
      interpolated = true;
      i += 1;
    }
  } else {
    return null;
  }

  if (source[i] !== '"') return null;
  return { quoteIndex: i, interpolated, verbatim };
}

function consumeCSharpInterpolationExpression(source, start) {
  let i = start;
  let braceDepth = 0;
  let conditionalDepth = 0;

  while (i < source.length) {
    if (source.startsWith('//', i)) {
      while (i < source.length && source[i] !== '\r' && source[i] !== '\n') i += 1;
      continue;
    }
    if (source.startsWith('/*', i)) {
      const close = source.indexOf('*/', i + 2);
      if (close === -1) return source.length;
      i = close + 2;
      continue;
    }

    const char = source[i];
    if (char === '"' || char === "'") {
      const rawEnd = char === '"' ? consumeCSharpRawString(source, i) : i;
      i = rawEnd > i ? rawEnd : consumeString(source, i, char);
      continue;
    }
    if (char === '$' || char === '@') {
      const nestedStringEnd = consumeCSharpString(source, i);
      if (nestedStringEnd > i) {
        i = nestedStringEnd;
        continue;
      }
    }

    if (char === '{') {
      braceDepth += 1;
      i += 1;
      continue;
    }
    if (char === '}') {
      if (braceDepth === 0) return i + 1;
      braceDepth -= 1;
      i += 1;
      continue;
    }

    // Do not mistake the ':' in a conditional expression for a format separator.
    if (braceDepth === 0 && char === '?' &&
        source[i + 1] !== '?' && source[i + 1] !== '.' && source[i + 1] !== '[') {
      conditionalDepth += 1;
    } else if (braceDepth === 0 && char === ':' && conditionalDepth > 0) {
      conditionalDepth -= 1;
    }
    i += 1;
  }

  return source.length;
}

// C# 11 raw string literal: optional $ prefix(es), then three or more quotes.
// Returns the end index, or `start` when no raw string begins here.
function consumeCSharpRawString(source, start) {
  let i = start;
  while (source[i] === '$') i += 1;
  const dollars = i - start;
  const quoteStart = i;
  while (source[i] === '"') i += 1;
  const quotes = i - quoteStart;
  if (quotes < 3) return start;

  while (i < source.length) {
    const char = source[i];
    if (char === '"') {
      let run = 0;
      while (source[i + run] === '"') run += 1;
      i += run;
      if (run >= quotes) return i;
      continue;
    }
    if (dollars && char === '{') {
      let run = 0;
      while (source[i + run] === '{') run += 1;
      i += run;
      if (run >= dollars) {
        i = consumeCSharpInterpolationExpression(source, i);
        // The expression consumed one closing brace; a $$ literal needs matching extras.
        for (let extra = 1; extra < dollars && source[i] === '}'; extra += 1) i += 1;
      }
      continue;
    }
    i += 1;
  }

  // Preserve unterminated literals rather than guessing where they end.
  return source.length;
}

function consumeCSharpString(source, start) {
  const raw = consumeCSharpRawString(source, start);
  if (raw > start) return raw;
  const opening = csharpStringOpening(source, start);
  if (!opening) return start;

  let i = opening.quoteIndex + 1;
  while (i < source.length) {
    const char = source[i];
    if (opening.verbatim && char === '"') {
      if (source[i + 1] === '"') {
        i += 2;
        continue;
      }
      return i + 1;
    }
    if (!opening.verbatim && char === '\\') {
      i += 2;
      continue;
    }
    if (opening.interpolated && char === '{') {
      if (source[i + 1] === '{') {
        i += 2;
        continue;
      }
      i = consumeCSharpInterpolationExpression(source, i + 1);
      continue;
    }
    if (opening.interpolated && char === '}' && source[i + 1] === '}') {
      i += 2;
      continue;
    }
    if (!opening.verbatim && char === '"') return i + 1;
    i += 1;
  }

  // Preserve unterminated literals rather than guessing where they end.
  return source.length;
}

const rustRawOpening = /(?<!\p{XID_Continue})b?r(#*)"/uy;

function consumeRustRawString(source, start) {
  rustRawOpening.lastIndex = start;
  const opening = rustRawOpening.exec(source);
  if (!opening) return start;

  const terminator = '"' + opening[1];
  const close = source.indexOf(terminator, rustRawOpening.lastIndex);
  return close === -1 ? source.length : close + terminator.length;
}

const rustLifetime = /'(?:r#)?[_\p{XID_Start}]\p{XID_Continue}*/uy;

function consumeRustLifetime(source, start) {
  rustLifetime.lastIndex = start;
  if (!rustLifetime.test(source)) return start;
  // An apostrophe after the identifier belongs to a character literal, not a lifetime.
  return source[rustLifetime.lastIndex] === "'" ? start : rustLifetime.lastIndex;
}

const cssWhitespace = /[ \t\r\n\f]/;
// Hex escapes can consume one whitespace character, including a CRLF pair.
function cssEscapeEnd(source, start) {
  const hex = /^[\da-f]{1,6}/i.exec(source.slice(start + 1, start + 7));
  if (!hex) return Math.min(start + (source.startsWith('\r\n', start + 1) ? 3 : 2), source.length);
  const end = start + 1 + hex[0].length;
  if (source.startsWith('\r\n', end)) return end + 2;
  return cssWhitespace.test(source[end] || '') ? end + 1 : end;
}
function lineEnd(source, index) {
  while (index < source.length && source[index] !== '\r' && source[index] !== '\n') index += 1;
  return index;
}
// Returns the end of an unquoted CSS url(...) token, or `start` when none begins there.
// Its contents may hold `//`, as in url(//cdn.example.test/a.png), which is not a line comment.
// CSS allows whitespace, including line breaks, around the URL inside the parentheses.
// A quoted URL is left to the string handling. A malformed token keeps the rest of the
// line on which it stops, so a value that may not be a comment is never removed.
// Returns the index after `url(` at `start`, where any of the three letters may be a CSS
// escape such as `u\72l(` or `\75rl(`, or -1 when no `url(` starts there.
function urlNameEnd(source, start) {
  // A Less mixin such as .url(...) or #url(...) has ordinary arguments.
  if (/[\w.#$@-]/.test(source[start - 1] || '')) return -1;
  let i = start;
  for (const letter of 'url') {
    if (source[i] === '\\') {
      const hex = /^[\da-f]{1,6}/i.exec(source.slice(i + 1, i + 7));
      const code = hex ? parseInt(hex[0], 16) : (source.charCodeAt(i + 1) || 0);
      if (String.fromCodePoint(code > 0x10ffff ? 0xfffd : code).toLowerCase() !== letter) return -1;
      i = cssEscapeEnd(source, i);
    } else if ((source[i] || '').toLowerCase() === letter) i += 1;
    else return -1;
  }
  return source[i] === '(' ? i + 1 : -1;
}
function consumeCssUrl(source, start, profile, onComment) {
  const open = urlNameEnd(source, start);
  if (open < 0) return start;
  let i = open;
  while (cssWhitespace.test(source[i] || '')) i += 1;
  if (source[i] === '"' || source[i] === "'") return start;
  // Sass evaluates a variable argument as an expression, including comments.
  if (profile.interpolatedStrings && source[i] === '$') return start;
  // A paired backtick argument is JavaScript in Less. In Sass it is URL text.
  if (source[i] === '`' && profile.strings.includes('`')) {
    const close = source.indexOf('`', i + 1);
    if (close !== -1 && /^\s*\)/.test(source.slice(close + 1))) return start;
  }
  // An unescaped opening parenthesis starts a preprocessor expression.
  // Let the ordinary scanner handle its comments, strings and nested URLs.
  let literalSlashes = false;
  while (i < source.length) {
    if (source.startsWith('#{', i)) i = interpolationEnd(source, i + 1, onComment);
    else if (source.startsWith('@{', i)) i = interpolationEnd(source, i + 1);
    else if (source.startsWith('//', i)) { literalSlashes = true; i += 2; }
    else if (source[i] === '\\') i = cssEscapeEnd(source, i);
    else if (source[i] === '"' || source[i] === "'") i = consumeInterpolatedString(source, i, source[i]);
    else if (source[i] === '(') return start;
    else if (source[i] === ')') return i + 1;
    else if (cssWhitespace.test(source[i])) {
      let next = i;
      while (cssWhitespace.test(source[next] || '')) next += 1;
      if (source[next] === ')') return next + 1;
      // Preserve an incomplete literal URL conservatively. With no protected
      // slashes this may be a Sass expression such as `$base + "/image"`.
      return literalSlashes ? lineEnd(source, i) : start;
    } else i += 1;
  }
  return source.length;
}
// A `//` right after a URL scheme, as in `--logo: https://example.test/a.svg`, is part of
// a URL value rather than a SCSS or Less line comment. A name that starts a declaration,
// such as `color:` after `{` or `;`, or a `$`/`@` variable, is not a scheme.
function followsUrlScheme(source, index, truncated = false, context = null, hasAddress = true) {
  let k = index - 1;
  if (source[k] !== ':') return false;
  let wordStart = k;
  while (wordStart > 0 && /[a-z\d+.-]/i.test(source[wordStart - 1])) wordStart -= 1;
  if (wordStart === 0 && truncated) return null;
  if (wordStart === k || !/[a-z]/i.test(source[wordStart])) return false;
  k = wordStart - 1;
  if (k >= 0 && /[\w$@\\-]/.test(source[k])) return false;
  while (k >= 0 && cssWhitespace.test(source[k])) k -= 1;
  if (k < 0) return truncated ? null : false;
  // A comma only introduces another map key inside parentheses. Use the
  // tracked prelude so braces in @media @{type} don't end the statement.
  if (context?.mapKeys && context.parens && (source[k] === '(' || source[k] === ',')) {
    // Parentheses can also hold a list of web URLs. Preserve those even in
    // a snippet that has not yet been quoted for a Sass compiler.
    return hasAddress;
  }
  if (source[k] === '(' && /^\s*@(media|supports|container)\b/i.test(context?.prelude || '')) return false;
  return !['{', '}', ';'].includes(source[k]);
}
// A map value can itself be a function. Only a comma or closing parenthesis
// outside its arguments can finish the entry on this line.
function endsMapEntry(line) {
  // Commas in a selector list introduce another selector, not a map entry.
  if (/^[^;{}]*\{/.test(line)) return false;
  let depth = 0;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (c === '"' || c === "'") i = consumeString(line, i, c) - 1;
    else if (c === '\\') i = cssEscapeEnd(line, i) - 1;
    else if (c === '(') depth += 1;
    else if (depth && c === ')') depth -= 1;
    else if (!depth && (c === ')' || c === ',')) return true;
    else if (!depth && /[;:{}]/.test(c)) return false;
  }
  return false;
}
// Runs followsUrlScheme on the output already written, reading further back only while
// the answer depends on earlier text, as after a long run of spaces.
function outputFollowsUrlScheme(output, state, source, start) {
  trackCssContext(output, state);
  let hasAddress = start < source.length && !cssWhitespace.test(source[start]);
  if (hasAddress && state.mapKeys && state.parens) {
    // In (https://note\n red), the next line supplies the map value. In a
    // URL list the address is followed by a separator or closing parenthesis.
    // Inspect the line once, including punctuation in the comment itself.
    if (state.addressLineEnd === undefined || start > state.addressLineEnd) {
      state.addressLineEnd = lineEnd(source, start);
      let i = state.addressLineEnd;
      let last = i - 1;
      while (last >= start && cssWhitespace.test(source[last])) last -= 1;
      while (i < source.length && cssWhitespace.test(source[i])) i += 1;
      const next = source.slice(i, lineEnd(source, i));
      state.continuedList = source[last] === ',';
      const anotherUrl = state.continuedList && /^[a-z][a-z\d+.-]*:\/\//i.test(next);
      state.closedList = /\)\s*(?:![\w-]+\s*)?;/.test(source.slice(start, state.addressLineEnd));
      state.addressLine = i === source.length || /[,);]/.test(source[i]) || anotherUrl || (state.closedList && !endsMapEntry(next));
    }
    // A bare web URL may have a single-label host. In an ambiguous mixed
    // list prefer to keep the URL, including its trailing separator.
    const web = /\b(?:https?|wss?|s?ftp|file|s3):$/i.test(outputTail(output, 12));
    const item = source.slice(start, state.addressLineEnd);
    const address = web || /^[^\s,);./]*[./]/.test(item);
    const anotherItem = /^[^\s,);]+,\s*(?:[a-z][a-z\d+.-]*:\/\/|[^\s,);]+,)/i.test(item);
    hasAddress = state.addressLine || anotherItem || (address && (state.closedList || state.continuedList));
  }
  for (let length = 200; ; length *= 4) {
    const tail = outputTail(output, length);
    const result = followsUrlScheme(tail, tail.length, tail.length >= length, state, hasAddress);
    if (result !== null) return result;
  }
}
// Returns the end of a bare URL that starts with the `//` at `start`, as in `$cdn: https://a//b`,
// reading `#{...}` and `@{...}` interpolation inside it whole.
function bareUrlEnd(source, start) {
  let i = start + 2;
  let depth = 0;
  let brackets = 0;
  while (i < source.length && !cssWhitespace.test(source[i]) && !'}"'.includes(source[i]) && !source.startsWith('/*', i)) {
    // Matrix parameters can have a value (;v=1) or be a flag before the next path segment.
    if (source[i] === ';' && !/^;[\w.~-]+[=/?#;]/.test(source.slice(i))) break;
    if (source[i] === ')' && depth === 0) break;
    if (source[i] === ']' && brackets === 0) break;
    if (source[i] === '(') depth += 1;
    if (source[i] === ')') depth -= 1;
    if (source[i] === '[') brackets += 1;
    if (source[i] === ']') brackets -= 1;
    if (source.startsWith('#{', i) || source.startsWith('@{', i)) i = interpolationEnd(source, i + 1);
    else i += source[i] === '\\' ? 2 : 1;
  }
  return Math.min(i, source.length);
}
// Scans nested SCSS and Less interpolation and the strings inside it from `i` until
// `stack` empties, and returns the index after that. Each entry is an open interpolation
// ({ depth }), URL ({ parens }) or string ({ quote }). Deep nesting cannot overflow the call stack.
function scanNested(source, i, stack, onComment) {
  while (i < source.length) {
    const top = stack[stack.length - 1];
    const char = source[i];
    // Interpolation may itself contain url(//host/...) or another string.
    // Enter URL mode on this same stack instead of calling back into the URL scanner.
    const expression = !top.quote && top.parens !== 1;
    const open = expression && (char === 'u' || char === 'U' || char === '\\')
      ? urlNameEnd(source, i) : -1;
    if (open > i && !/^\s*\$/.test(source.slice(open))) { stack.push({ parens: 1 }); i = open; }
    else if (char === '\\') i = cssEscapeEnd(source, i);
    else if (top.quote) {
      if (source.startsWith('#{', i)) { stack.push({ depth: 1 }); i += 2; }
      else { if (char === top.quote) stack.pop(); i += 1; }
    } else if (char === '"' || char === "'") { stack.push({ quote: char }); i += 1; }
    else if (expression && (source.startsWith('/*', i) || source.startsWith('//', i))) {
      const end = source[i + 1] === '*' ? consumeBlockComment(source, i, '/*', '*/') : lineEnd(source, i);
      if (onComment) onComment(i, end);
      i = end;
    } else if (top.parens) {
      if (source.startsWith('#{', i)) { stack.push({ depth: 1 }); i += 2; }
      else {
        if (char === '(') top.parens += 1;
        if (char === ')' && --top.parens === 0) stack.pop();
        i += 1;
      }
    }
    else {
      if (char === '{') top.depth += 1;
      else if (char === '}' && --top.depth === 0) stack.pop();
      i += 1;
    }
    if (stack.length === 0) return i;
  }
  return source.length;
}
// Returns the end of a SCSS string at `start`, reading `#{...}` inside it whole, so
// `"#{"//"}"` with the same quote nested in the interpolation is one string.
function consumeInterpolatedString(source, start, delimiter) {
  return scanNested(source, start + 1, [{ quote: delimiter }]);
}
// Returns the index after the `}` that closes the interpolation whose `{` is at `start`.
function interpolationEnd(source, start, onComment) {
  return scanNested(source, start, [{ depth: 0 }], onComment);
}
// Keep URL text intact and strip only comments inside Sass expressions.
function readStylesheetToken(source, start, profile) {
  const parts = [];
  let from = start;
  const onComment = profile.interpolatedStrings ? (open, close) => {
    parts.push(source.slice(from, open));
    appendLineBreaks(source, open, close, parts);
    from = close;
  } : undefined;
  const end = source[start] === '#' ? interpolationEnd(source, start + 1, onComment)
    : consumeCssUrl(source, start, profile, onComment);
  if (end === start) return null;
  parts.push(source.slice(from, end));
  return { text: parts.join(''), end };
}
// Returns the end of a custom property name such as `--café`, `--a\:b` or `--\66 oo` at
// `start`, counting CSS escapes and non-ASCII characters as name characters.
function customPropertyNameEnd(source, start) {
  let i = start + 2;
  while (i < source.length) {
    if (source.startsWith('#{', i) || source.startsWith('@{', i)) i = interpolationEnd(source, i + 1);
    else if (source[i] === '\\' && i + 1 < source.length && !/[\r\n\f]/.test(source[i + 1])) {
      i = cssEscapeEnd(source, i);
    } else if (/[\w-]/.test(source[i]) || source.charCodeAt(i) >= 0x80) i += 1;
    else break;
  }
  return i;
}
// Returns where the value of a custom property declaration such as `--x: a // b;` ends,
// or -1 when no declaration begins at `start`. Sass and Less pass these values through to
// CSS as written, so a `//` before that point is part of the value, not a line comment.
// `previous` is the last significant character already written, so comments before the
// declaration are ignored. The value ends at `;` or at the `}` that closes its rule,
// outside strings, block comments and brackets. A quote that is not closed before an
// unescaped line break ends the value at that line; an escaped line break continues it.
function customPropertyValueEnd(source, start, previous, profile) {
  if (!source.startsWith('--', start) || !['', '{', '}', ';'].includes(previous)) return -1;
  let i = customPropertyNameEnd(source, start);
  while (cssWhitespace.test(source[i] || '') || source.startsWith('/*', i)) {
    i = source.startsWith('/*', i) ? consumeBlockComment(source, i, '/*', '*/') : i + 1;
  }
  if (source[i] !== ':') return -1;
  i += 1;
  let depth = 0;
  while (i < source.length) {
    const char = source[i];
    if (char === '"' || char === "'") {
      let j = i + 1;
      while (j < source.length && source[j] !== char && source[j] !== '\r' && source[j] !== '\n') {
        if (profile.interpolatedStrings && source.startsWith('#{', j)) j = interpolationEnd(source, j + 1);
        else j += source[j] === '\\' ? (source.startsWith('\r\n', j + 1) ? 3 : 2) : 1;
      }
      if (source[j] !== char) return lineEnd(source, j);
      i = j + 1;
    } else if (char === '`' && profile.strings.includes('`')) {
      // Less inline JavaScript, which may contain `;` or `}`.
      const close = source.indexOf('`', i + 1);
      if (close < 0) return lineEnd(source, i);
      i = close + 1;
    } else if (source.startsWith('/*', i)) i = consumeBlockComment(source, i, '/*', '*/');
    else if (source.startsWith('#{', i) || source.startsWith('@{', i)) i = interpolationEnd(source, i + 1);
    else if (source.startsWith('//', i) && followsUrlScheme(source, i)) i = bareUrlEnd(source, i);
    else if (char === 'u' || char === 'U' || char === '\\') {
      const end = consumeCssUrl(source, i, profile);
      i = end > i ? end : char === '\\' ? cssEscapeEnd(source, i) : i + 1;
    }
    else if (char === '(' || char === '[' || char === '{') { depth += 1; i += 1; }
    else if ((char === ')' || char === ']' || char === '}') && depth > 0) { depth -= 1; i += 1; }
    else if (depth === 0 && (char === ';' || char === '}')) return i;
    else i += 1;
  }
  return source.length;
}
// Returns up to the last `length` characters already written, with comments removed.
function outputTail(output, length = 200) {
  let tail = '';
  for (let k = output.length - 1; k >= 0 && tail.length < length; k -= 1) tail = output[k] + tail;
  return tail;
}
// Compiler output decides which blocks hold declarations. Dart Sass parses `--x:hover {`
// inside @media or @supports blocks with no enclosing style rule as a nested rule, while Less parses it as
// a custom property there; both treat @layer, @scope and @document blocks as declaration
// blocks. So only SCSS @media and @supports outside any declaration block hold rules.
const ruleListAtRules = { SCSS: /^@(?:media|supports)\b/i };
// True when the output already written is inside a block that holds declarations: a style
// rule, or any block nested in one. At the top level, `--widget:hover {` is a selector.
// `state` carries the open blocks between calls, so each chunk is read once, and skips the
// chunks listed in `state.opaque`. `state.quotes` lists the profile's string delimiters, so
// braces in strings, escapes and Less backtick JavaScript are not counted.
function trackCssContext(output, state) {
  if (output.length < state.chunk) Object.assign(state, { chunk: 0, blocks: [], declarationBlocks: 0, parens: 0, prelude: '', quote: '', escape: false, opaque: new Set(), interpolation: 0 });
  for (; state.chunk < output.length; state.chunk += 1) {
    // An unquoted url(...) is written as one chunk; braces inside it are part of the URL.
    if (state.opaque.has(state.chunk)) { state.afterInterpolation = false; continue; }
    for (const char of output[state.chunk]) {
      state.afterInterpolation = false;
      if (!state.escape && !state.quote && !state.interpolation) {
        if (char === '(') state.parens += 1;
        else if (char === ')' && state.parens > 0) state.parens -= 1;
        else if (char === ';') state.parens = 0;
      }
      // An escaped selector character cannot introduce interpolation.
      if (state.escape) { state.escape = false; state.prelude += 'x'; }
      else if (char === '\\') { state.escape = true; state.prelude += char; }
      else if (state.quote) {
        if (char === state.quote || (char === '\n' && state.quote !== '`')) state.quote = '';
        if (state.interpolation > 0) state.prelude += char;
      }
      else if (state.quotes.includes(char)) { state.quote = char; if (state.interpolation > 0) state.prelude += char; }
      // `#{...}` and `@{...}` interpolation, as in `@media #{$bp}`, is part of the prelude.
      else if (char === '{' && (state.interpolation > 0 || state.prelude.endsWith('#') || state.prelude.endsWith('@'))) {
        state.interpolation += 1;
        state.prelude += char;
      } else if (char === '}' && state.interpolation > 0) {
        state.interpolation -= 1;
        state.afterInterpolation = state.interpolation === 0;
        state.prelude += char;
      } else if (char === '{') {
        const holdsDeclarations = state.declarationBlocks > 0 || !(state.ruleList && state.ruleList.test(state.prelude.trim()));
        state.blocks.push(holdsDeclarations);
        if (holdsDeclarations) state.declarationBlocks += 1;
        state.prelude = '';
      } else if (char === '}') {
        if (state.blocks.pop()) state.declarationBlocks -= 1;
        state.prelude = '';
      } else if (char === ';') state.prelude = '';
      else state.prelude += char;
    }
  }
  // A suffix immediately following interpolation continues a selector such as .b#{$m}--mod.
  return state.declarationBlocks > 0 && !state.afterInterpolation && !state.interpolation;
}
function lastSignificant(output) {
  for (let k = output.length - 1; k >= 0; k -= 1) {
    const match = /\S(?=\s*$)/.exec(output[k]);
    if (match) return match[0];
  }
  return '';
}
function consumeBlockComment(source,start,opening,closing,nested=false,unterminatedEnd=source.length){let i=start+opening.length;let depth=1;while(i<source.length){if(nested&&source.startsWith(opening,i)){depth+=1;i+=opening.length;continue;}if(source.startsWith(closing,i)){depth-=1;i+=closing.length;if(depth===0)return i;continue;}i+=1;}return unterminatedEnd;}

// The pragmas GHC documents, plus the OPTIONS_* forms of other tools. GHC ignores their case.
const haskellPragma = /^\{-#\s*(?:LANGUAGE|OPTIONS(?:_[A-Z0-9]+)?|INCLUDE|WARNING|DEPRECATED|MINIMAL|(?:NO|NOT)?INLINE|INLINE?ABLE|OPAQUE|SPECIALI[SZ]E|SOURCE|RULES|(?:NO)?UNPACK|OVERLAPPING|OVERLAPPABLE|OVERLAPS|INCOHERENT|COMPLETE|ANN|LINE|COLUMN|SCC|CTYPE)(?![\w'])[\s\S]*#-\}$/i;

// `#|` only opens a comment at the start of a Common Lisp token. In `a#|b|`, the `#`
// belongs to the symbol and `|b|` is its quoted part.
function startsCommonLispComment(source, start, previousCommentEnd) {
  return source.startsWith('#|', start)
    && (start === 0 || start === previousCommentEnd || /[\s()'"`,;]/.test(source[start - 1]));
}


function consumeBracketArgument(source, start, comment = false) {
  const opening = (comment ? /^#\[(=*)\[/ : /^\[(=*)\[/).exec(source.slice(start));
  if (!opening) return start;
  const closing = ']' + opening[1] + ']';
  const contentStart = start + opening[0].length;
  const close = source.indexOf(closing, contentStart);
  return close === -1 ? source.length : close + closing.length;
}

// Comments that Python tools act on, from the text after the `#`. Codes belong to the
// directive; an explanation after them does not. Formatter controls must stand alone.
const pythonDirective = new RegExp('^\\s*(?:' + [
  /type:\s*ignore(?!\w)(?:\[[^\]]*\])?/,
  /(?:(?:flake8|ruff)\s*:\s*)?noqa(?![\w-])(?:\s*:\s*[A-Z]+\d+(?:[,\s]+[A-Z]+\d+)*(?!\w))?/,
  /pragma\s*:?\s*no\s+(?:cover|branch)(?![\w-])/,
  /fmt:\s*(?:off|on|skip)(?=\s*$)/,
].map(rule => rule.source).join('|') + ')', 'i');

// Returns the directives in a comment as written, without its other text. Tools allow
// several in one comment, each after its own `#`, as in `# type: ignore[x]  # noqa: E501`.
function pythonDirectives(comment) {
  let kept = '';
  let keptEnd = 0;
  for (const part of comment.matchAll(/#([^#]*)/g)) {
    const directive = pythonDirective.exec(part[1]);
    if (!directive) continue;
    const between = comment.slice(keptEnd, part.index);
    if (kept) kept += /^\s*$/.test(between) ? between : '  ';
    kept += '#' + directive[0];
    keptEnd = part.index + 1 + directive[0].length;
  }
  return kept;
}

const pythonFStringPrefix = /(?:^|[^\p{ID_Continue}])([rR]?[fFtT]|[fFtT][rR])$/u;

// Returns the opening of the f-string or t-string whose quote is at `quote`, or null.
function pythonFStringOpening(source, quote) {
  const prefix = pythonFStringPrefix.exec(source.slice(Math.max(0, quote - 3), quote));
  if (!prefix) return null;
  return { delimiter: pythonDelimiter(source, quote), raw: /r/i.test(prefix[1]) };
}

function pythonDelimiter(source, quote) {
  const triple = source[quote].repeat(3);
  return source.startsWith(triple, quote) ? triple : source[quote];
}

// Returns the end of the f-string whose quote is at `start`. Since Python 3.12 its `{...}` fields can
// hold any string, also with the same quotes, and comments. The open parts are kept on a stack.
function consumePythonFString(source, start, opening) {
  const stack = [opening];
  let i = start + opening.delimiter.length;
  while (stack.length && i < source.length) {
    const top = stack[stack.length - 1];
    const char = source[i];
    if (top.delimiter || top.formatSpec) {
      if (top.delimiter && source.startsWith(top.delimiter, i)) {
        stack.pop();
        i += top.delimiter.length;
      } else if (top.delimiter && source.startsWith('{{', i)) {
        i += 2;
      } else if (char === '{') {
        stack.push({ depth: 0 });
        i += 1;
      } else if (top.formatSpec && char === '}') {
        stack.pop();
        i += 1;
      } else if (char === '\\') {
        const name = top.delimiter && !top.raw && source.startsWith('\\N{', i) ? source.indexOf('}', i) : -1;
        // A backslash does not escape the brace of a field.
        i = name !== -1 ? name + 1 : i + (source[i + 1] === '{' ? 1 : 2);
      } else if (top.delimiter?.length === 1 && (char === '\r' || char === '\n')) {
        break;
      } else {
        i += 1;
      }
    } else if (char === '#') {
      i = lineEnd(source, i);
    } else if (char === '"' || char === "'") {
      const nested = pythonFStringOpening(source, i);
      if (nested) {
        stack.push(nested);
        i += nested.delimiter.length;
      } else {
        i = consumeString(source, i, pythonDelimiter(source, i));
      }
    } else {
      if ('([{'.includes(char)) top.depth += 1;
      else if (char === '}' && top.depth === 0) stack.pop();
      else if (')]}'.includes(char)) top.depth -= 1;
      else if (char === ':' && top.depth === 0) top.formatSpec = true;
      i += 1;
    }
  }
  // Keep the rest if something is not closed, rather than guessing where it ends.
  return stack.length ? source.length : i;
}

function consumePairedLiteral(source, start, opening, closing, allowInterpolation) {
  const paired = opening !== closing;
  let depth = 1;
  let interpolationDepth = 0;
  let i = start + opening.length;
  while (i < source.length) {
    if (source[i] === '\\') {
      i += 2;
      continue;
    }
    if (allowInterpolation && source.startsWith('#{', i)) {
      interpolationDepth += 1;
      i += 2;
      continue;
    }
    if (interpolationDepth > 0) {
      if (source[i] === '{') interpolationDepth += 1;
      else if (source[i] === '}') interpolationDepth -= 1;
      i += 1;
      continue;
    }
    if (paired && source.startsWith(opening, i)) {
      depth += 1;
      i += opening.length;
      continue;
    }
    if (source.startsWith(closing, i)) {
      depth -= 1;
      i += closing.length;
      if (depth === 0) return i;
      continue;
    }
    i += 1;
  }
  return source.length;
}

function consumeRubyPercentLiteral(source, start) {
  if (start > 0 && /[A-Za-z0-9_]/.test(source[start - 1])) return start;
  const match = /^%([qQrwWiIxs])([^ \t\r\nA-Za-z0-9_])/u.exec(source.slice(start));
  if (!match) return start;
  const opening = match[2];
  const pairs = { '(': ')', '[': ']', '{': '}', '<': '>' };
  const closing = pairs[opening] || opening;
  const interpolation = 'QWIxr'.includes(match[1]);
  return consumePairedLiteral(source, start + match[0].length - opening.length, opening, closing, interpolation);
}

function consumeElixirSigil(source, start) {
  if (start > 0 && /[A-Za-z0-9_]/.test(source[start - 1])) return start;
  const match = /^~([a-zA-Z])([^ \t\r\nA-Za-z0-9_])/u.exec(source.slice(start));
  if (!match) return start;
  const opening = match[2];
  const pairs = { '(': ')', '[': ']', '{': '}', '<': '>' };
  const closing = pairs[opening] || opening;
  const allowInterpolation = match[1] === match[1].toLowerCase();
  let literalStart = start + match[0].length - opening.length;
  let delimiter = opening;
  if ((opening === '"' || opening === "'") && source.startsWith(opening.repeat(3), literalStart)) {
    delimiter = opening.repeat(3);
    literalStart += 2;
  }
  const end = consumePairedLiteral(source, literalStart, delimiter, delimiter === opening ? closing : delimiter, allowInterpolation);
  return end;
}

function appendLineBreaks(source,start,end,output,unicode=false){const removed=source.slice(start,end);const pattern=unicode?/\r\n|\r|\n|\u2028|\u2029/g:/\r\n|\r|\n/g;const breaks=removed.match(pattern);if(breaks)output.push(breaks.join(''));}
function matchesLineMarker(source,index,markers){for(const marker of markers.slice().sort((a,b)=>b.length-a.length))if(source.startsWith(marker,index))return marker;return'';}
function isContinuedPropertiesLine(source, lineStart) {
  if (lineStart <= 0) return false;
  let index = lineStart - 1;
  if (source[index] === '\n' && source[index - 1] === '\r') index -= 1;
  if (source[index] === '\r' || source[index] === '\n') index -= 1;
  let backslashes = 0;
  while (index >= 0 && source[index] === '\\') {
    backslashes += 1;
    index -= 1;
  }
  return backslashes % 2 === 1;
}
function consumeRegex(source, start, requireClose = false) {
  let i = start + 1;
  let inClass = false;
  const lineBreak = requireClose ? /[\r\n\u2028\u2029]/ : /[\r\n]/;
  while (i < source.length) {
    if (source[i] === '\\') {
      if (requireClose && lineBreak.test(source[i + 1])) return -1;
      i += 2;
      continue;
    }
    if (source[i] === '[') inClass = true;
    if (source[i] === ']') inClass = false;
    if (source[i] === '/' && !inClass) {
      i += 1;
      while (/[a-z]/i.test(source[i] || '')) i += 1;
      return i;
    }
    if (lineBreak.test(source[i])) break;
    i += 1;
  }
  return requireClose ? -1 : i;
}

// Removing a block comment must not turn e.g. "return/**/x" into "returnx".
const joinedTemplateTokens = /[$\p{ID_Continue}]{2}|\d\.|\+\+|--|\/[a-z/*]/u;

function stripTemplateLiteral(source, start, output, preserveToolchain) {
  const checkpoint = output.length;
  // Each open template is either in literal text (0) or a braced expression.
  const depths = [0];
  let copyFrom = start;
  let i = start + 1;
  let tokenEnd = i;
  while (i < source.length) {
    const top = depths.length - 1;
    const char = source[i];
    if (depths[top] === 0) {
      if (char === '\\') {
        i += 2;
      } else if (source.startsWith('${', i)) {
        depths[top] = 1;
        i += 2;
        tokenEnd = i;
      } else if (char === '`') {
        i += 1;
        depths.pop();
        if (!depths.length) {
          output.push(source.slice(copyFrom, i));
          return i;
        }
        tokenEnd = i;
      } else {
        i += 1;
      }
      continue;
    }

    if (source.startsWith('//', i) || source.startsWith('/*', i)) {
      if (copyFrom < i) output.push(source.slice(copyFrom, i));
      const line = source[i + 1] === '/';
      let end = i + 2;
      if (line) {
        while (end < source.length && !/[\r\n\u2028\u2029]/.test(source[end])) end += 1;
      } else {
        const close = source.indexOf('*/', end);
        if (close === -1) break;
        end = close + 2;
      }
      if (preserveToolchain && isToolchainDirective(source.slice(i, end))) {
        output.push(source.slice(i, end));
      } else if (!line) {
        const breaks = source.slice(i, end).replace(/[^\r\n\u2028\u2029]/g, '');
        if (breaks) output.push(breaks);
        else if (joinedTemplateTokens.test(output[output.length - 1].slice(-1) + source.charAt(end))) output.push(' ');
      }
      i = end;
      copyFrom = i;
      continue;
    }

    // Ignore comments and whitespace when deciding between division and a regex.
    if (char === '/') {
      const afterObject = depths[top] === 1 && source[tokenEnd - 1] === '}';
      if (afterObject || !looksLikeRegexStart(source, tokenEnd)) {
        // A division operator can itself be followed by a regex operand.
        tokenEnd = 0;
        i += 1;
        continue;
      }
      i = consumeRegex(source, i, true);
      if (i === -1) break;
    } else if (char === '"' || char === "'") {
      i = consumeString(source, i, char);
    } else {
      if (char === '`') depths.push(0);
      if (char === '{') depths[top] += 1;
      if (char === '}') depths[top] -= 1;
      i += 1;
    }
    if (!/\s/.test(char)) tokenEnd = i;
  }

  // Discard edits inside the entire unfinished template, including nested ones.
  output.length = checkpoint;
  output.push(source.slice(start));
  return source.length;
}

const cppRawOpening = /(?:u8|[uUL])?R"([^()\\]{0,16})\(/y;

function consumeCppRawString(source, start) {
  if (start > 0 && /[\w$\u0080-\uFFFF]/.test(source[start - 1])) return start;
  cppRawOpening.lastIndex = start;
  const opening = cppRawOpening.exec(source);
  // Delimiters must also be printable ASCII without spaces.
  if (!opening || /[^!-~]/.test(opening[1])) return start;

  const terminator = ')' + opening[1] + '"';
  const close = source.indexOf(terminator, cppRawOpening.lastIndex);
  return close === -1 ? source.length : close + terminator.length;
}

function swiftRawOpening(source, start) {
  let quoteStart = start;
  while (source[quoteStart] === '#') quoteStart += 1;
  if (source[quoteStart] !== '"') return { end: quoteStart };
  const hashes = source.slice(start, quoteStart);
  let quote = '"';
  if (source.startsWith('"""', quoteStart)) {
    quote = '"""';
    // A single-line raw literal can begin with quotes and still close on this line.
    for (let i = quoteStart + 2; i < source.length && source[i] !== '\r' && source[i] !== '\n'; i += 1) {
      if (source.startsWith('"' + hashes, i)) {
        quote = '"';
        break;
      }
    }
  }
  return { end: quoteStart + quote.length, close: quote + hashes, escape: '\\' + hashes, raw: true };
}

// Swift Package Manager reads the tools version from the first line of Package.swift that is
// not blank: `// swift-tools-version: 6.0`, optionally followed by `;` and more text.
const swiftToolsVersion = /^\s*\/\/[ \t]*swift-tools-version:[ \t]*\d+\.\d+(?:\.\d+)?(?:[-+][\w.+-]+)?[ \t]*(?:;[^\r\n]*)?(?=[\r\n]|$)/i;

function consumeSwiftRawString(source, start) {
  const opening = swiftRawOpening(source, start);
  if (!opening.close) return opening.end;

  // Interpolation is part of the preserved literal, but quotes inside its
  // expressions must not be mistaken for the outer closing delimiter.
  const frames = [opening];
  let i = opening.end;
  while (i < source.length) {
    const frame = frames[frames.length - 1];
    if (frame.close) {
      if (source.startsWith(frame.close, i) && (!frame.raw || source[i + frame.close.length] !== '#')) {
        i += frame.close.length;
        frames.pop();
        if (frames.length === 0) return i;
      } else if (source.startsWith(frame.escape, i)) {
        i += frame.escape.length;
        if (source[i] === '(') frames.push({ depth: 1 });
        i += 1;
      } else {
        i += 1;
      }
      continue;
    }

    if (source[i] === '#') {
      const raw = swiftRawOpening(source, i);
      if (raw.close) frames.push(raw);
      i = raw.end;
      continue;
    }
    if (source[i] === '"') {
      const quote = source.startsWith('"""', i) ? '"""' : '"';
      frames.push({ close: quote, escape: '\\' });
      i += quote.length;
      continue;
    }
    if (source.startsWith('/*', i)) {
      i = consumeBlockComment(source, i, '/*', '*/');
      continue;
    }
    if (source.startsWith('//', i)) {
      while (i < source.length && source[i] !== '\r' && source[i] !== '\n') i += 1;
      continue;
    }
    if (source[i] === '(') frame.depth += 1;
    else if (source[i] === ')' && --frame.depth === 0) frames.pop();
    i += 1;
  }

  return source.length;
}

function shellHeredocOpening(source, start) {
  // The three characters in a here-string (<<<) cannot start a heredoc.
  if (source[start - 1] === '<' || source[start + 2] === '<') return null;
  const stripTabs = source[start + 2] === '-';
  let i = start + (stripTabs ? 3 : 2);
  while (source[i] === ' ' || source[i] === '\t') i += 1;
  if (source[i] === '#') return null;

  // Remove quoting from the delimiter word only. Its spelling in the source stays intact.
  const wordStart = i;
  let delimiter = '', quote = '', quoted = false;
  for (; i < source.length && !/[\r\n]/.test(source[i]); i += 1) {
    const char = source[i];
    if (!quote && /[ \t;|&<>()]/.test(char)) break;
    if (!quote && (char === '"' || char === "'")) {
      quoted = true;
      quote = char;
    } else if (char === quote) {
      quote = '';
    } else if (char === '\\' && quote !== "'") {
      if (/[\r\n]/.test(source[i + 1])) {
        i += source.startsWith('\r\n', i + 1) ? 2 : 1;
      } else if (quote && !/["$\\\x60]/.test(source[i + 1])) {
        delimiter += char;
      } else {
        if (i + 1 === source.length) return null;
        quoted = true;
        delimiter += source[++i];
      }
    } else {
      delimiter += char;
    }
  }
  return quote || i === wordStart ? null : { delimiter, quoted, stripTabs, end: i };
}

function consumeShellHeredocs(source, newline, pending) {
  let i = newline;
  for (const { delimiter, quoted, stripTabs } of pending) {
    while (i < source.length) {
      i += source.startsWith('\r\n', i) ? 2 : 1;
      const start = i;
      // Unquoted bodies join backslash-newline pairs before testing for the delimiter.
      while (i < source.length && source[i] !== '\r' && source[i] !== '\n') {
        if (!quoted && source[i] === '\\' && i + 1 < source.length) {
          i += source.startsWith('\r\n', i + 1) ? 3 : 2;
        } else {
          i += 1;
        }
      }
      let line = source.slice(start, i);
      if (!quoted) line = line.replace(/\\(?:\r\n?|\n)/g, '');
      if (stripTabs) line = line.replace(/^\t+/, '');
      if (line === delimiter) break;
    }
  }
  return i;
}

const heredocOpening = /<<<[ \t]*(?:"([A-Za-z_\u0080-\uFFFF][\w\u0080-\uFFFF]*)"|'([A-Za-z_\u0080-\uFFFF][\w\u0080-\uFFFF]*)'|([A-Za-z_\u0080-\uFFFF][\w\u0080-\uFFFF]*))[ \t]*(?:\r\n|\r|\n)/y;

function startsHeredocInterpolation(source, index) {
  return (source[index] === '{' && source[index + 1] === '$') ||
    (source[index] === '$' && source[index + 1] === '{');
}

function consumeHeredoc(source, start) {
  heredocOpening.lastIndex = start;
  const opening = heredocOpening.exec(source);
  if (!opening) return start;

  const label = opening[1] || opening[2] || opening[3];
  const bodyStart = start + opening[0].length;
  const interpolating = !opening[2];
  let i = bodyStart;
  const frames = [];

  while (i < source.length) {
    if (frames.length === 0) {
      const atLineStart = i === bodyStart || source[i - 1] === '\n' || source[i - 1] === '\r';
      if (atLineStart) {
        let end = i;
        while (source[end] === ' ' || source[end] === '\t') end += 1;
        if (source.startsWith(label, end)) {
          const after = source[end + label.length];
          if (after === undefined || !/[A-Za-z0-9_\u0080-\uFFFF]/.test(after)) return end + label.length;
        }
      }

      if (interpolating && source[i] === '\\') { i += 2; continue; }
      if (interpolating && startsHeredocInterpolation(source, i)) {
        frames.push({ type: 'expression', depth: 1 });
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }

    const frame = frames[frames.length - 1];
    const char = source[i];

    if (frame.type === 'string') {
      if (char === '\\') { i += 2; continue; }
      if (char === frame.delimiter) { frames.pop(); i += 1; continue; }
      if (frame.interpolates && startsHeredocInterpolation(source, i)) {
        frames.push({ type: 'expression', depth: 1 });
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }

    if (source.startsWith('<<<', i)) {
      const nested = consumeHeredoc(source, i);
      if (nested > i) { i = nested; continue; }
    }

    if (char === "'" || char === '"' || char === String.fromCharCode(96)) {
      frames.push({ type: 'string', delimiter: char, interpolates: char !== "'" });
      i += 1;
      continue;
    }

    if (char === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n' && source[i] !== '\r') i += 1;
      continue;
    }
    if (char === '/' && source[i + 1] === '*') {
      const close = source.indexOf('*/', i + 2);
      i = close === -1 ? source.length : close + 2;
      continue;
    }
    if (char === '#' && source[i + 1] !== '[') {
      while (i < source.length && source[i] !== '\n' && source[i] !== '\r') i += 1;
      continue;
    }

    if (char === '{') frame.depth += 1;
    else if (char === '}') {
      frame.depth -= 1;
      if (frame.depth === 0) frames.pop();
    }
    i += 1;
  }

  // Keep an unterminated heredoc intact rather than guessing where it ends.
  return source.length;
}

const hclHeredocOpening = /<<-?([\p{ID_Start}_][\p{ID_Continue}-]*)\r?\n/uy;

// Returns the end of the HCL string or heredoc at `start`, or `start` if there is none. `${...}` and
// `%{...}` hold expressions with strings and heredocs of their own, so the open parts are kept on a stack.
function consumeHclTemplate(source, start) {
  const stack = [];
  let i = start;
  do {
    const top = stack[stack.length - 1];
    const char = source[i];
    if (!top || top.depth) {
      hclHeredocOpening.lastIndex = i;
      const heredoc = char === '<' ? hclHeredocOpening.exec(source) : null;
      if (heredoc) {
        stack.push({ marker: heredoc[1], indented: source[i + 2] === '-' });
        i += heredoc[0].length;
      } else if (char === '"') {
        stack.push({ quote: true });
        i += 1;
      } else if (!top) {
        return start;
      } else if (char === '#' || source.startsWith('//', i)) {
        i = lineEnd(source, i);
      } else if (source.startsWith('/*', i)) {
        i = consumeBlockComment(source, i, '/*', '*/');
      } else {
        if (char === '{') top.depth += 1;
        else if (char === '}' && --top.depth === 0) stack.pop();
        i += 1;
      }
      continue;
    }
    if (top.marker && source[i - 1] === '\n') {
      const end = lineEnd(source, i);
      // Only `<<-` permits indentation before the closing marker.
      if ((top.indented ? source.slice(i, end).trim() : source.slice(i, end)) === top.marker) {
        stack.pop();
        i = end;
        continue;
      }
    }
    if (source.startsWith('$${', i) || source.startsWith('%%{', i)) {
      i += 3;
    } else if (source.startsWith('${', i) || source.startsWith('%{', i)) {
      stack.push({ depth: 1 });
      i += 2;
    } else if (top.quote && (char === '\r' || char === '\n')) {
      break;
    } else {
      if (top.quote && char === '"') stack.pop();
      i += top.quote && char === '\\' ? 2 : 1;
    }
  } while (stack.length && i < source.length);
  // Keep the rest if something is not closed, rather than guessing where it ends.
  return stack.length ? source.length : i;
}

function consumeDockerHeredoc(source, start) {
  // The second or third '<' of a here-string (<<<) is not an opener.
  if (source[start - 1] === '<') return start;

  const lineBounds = (index) => {
    let lineStart = index;
    while (lineStart > 0 && source[lineStart - 1] !== '\n' && source[lineStart - 1] !== '\r') lineStart -= 1;
    let lineEnd = index;
    while (lineEnd < source.length && source[lineEnd] !== '\n' && source[lineEnd] !== '\r') lineEnd += 1;
    return { lineStart, lineEnd };
  };
  // Dockerfile's default escape joins a line ending in a backslash with the next.
  const continues = ({ lineStart, lineEnd }) => /\\[ \t]*$/.test(source.slice(lineStart, lineEnd));

  // A heredoc belongs to the logical instruction, which may span physical
  // lines joined by backslash continuations, so the opener can sit on a
  // later line than RUN/COPY/ADD. Walk back to where the instruction starts.
  let instruction = lineBounds(start);
  while (instruction.lineStart > 0) {
    let prevEnd = instruction.lineStart - 1;
    if (source[prevEnd] === '\n' && source[prevEnd - 1] === '\r') prevEnd -= 1;
    const prev = lineBounds(prevEnd);
    if (!continues(prev)) break;
    instruction = prev;
  }
  if (!/^[ \t]*(?:RUN|COPY|ADD)\b/i.test(source.slice(instruction.lineStart, start))) return start;

  // The bodies begin after the last physical line of the instruction, and
  // further openers may appear on its continued lines.
  let last = lineBounds(start);
  while (continues(last) && last.lineEnd < source.length) {
    const nextStart = nextLineStart(source, last.lineEnd);
    if (nextStart >= source.length) break;
    last = lineBounds(nextStart);
  }

  const text = source.slice(start, last.lineEnd);
  const openers = [];
  const opening = /<<(-)?[ \t]*(?:'([^'\s]+)'|"([^"\s]+)"|([A-Za-z_][\w.-]*))/y;
  let quote = '';
  for (let pos = 0; pos < text.length; pos += 1) {
    const char = text[pos];
    if (quote) {
      if (char === '\\') pos += 1;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") { quote = char; continue; }
    if (!text.startsWith('<<', pos)) continue;
    if (text[pos - 1] === '<' || text[pos + 2] === '<') continue;
    opening.lastIndex = pos;
    const match = opening.exec(text);
    if (!match) continue;
    openers.push({ delimiter: match[2] || match[3] || match[4], stripTabs: Boolean(match[1]) });
    pos = opening.lastIndex - 1;
  }
  if (openers.length === 0) return start;

  let i = last.lineEnd;
  if (source[i] === '\r' && source[i + 1] === '\n') i += 2;
  else if (source[i] === '\r' || source[i] === '\n') i += 1;
  else return source.length;

  for (const { delimiter, stripTabs } of openers) {
    let terminated = false;
    while (i <= source.length) {
      let end = i;
      while (end < source.length && source[end] !== '\n' && source[end] !== '\r') end += 1;
      const line = source.slice(i, end);
      const candidate = stripTabs ? line.replace(/^\t+/, '') : line;
      if (candidate === delimiter) {
        i = end;
        terminated = true;
        break;
      }
      if (end >= source.length) return source.length;
      i = end + ((source[end] === '\r' && source[end + 1] === '\n') ? 2 : 1);
    }
    if (!terminated) return source.length;
    if (i < source.length) i += (source[i] === '\r' && source[i + 1] === '\n') ? 2 : 1;
  }
  return i;
}

const dollarDelimiter = /\$(?:[A-Za-z_\u0080-\uFFFF][\w\u0080-\uFFFF]*)?\$/y;
const delimiterCommand = /[ \t]*DELIMITER[ \t]+(\S+)[ \t]*(?=\r|\n|$)/iy;

function consumeDollarQuote(source, start) {
  // PostgreSQL allows dollar signs inside unquoted identifiers.
  if (start > 0 && /[\w$\u0080-\uFFFF]/.test(source[start - 1])) return start;
  dollarDelimiter.lastIndex = start;
  const delimiter = dollarDelimiter.exec(source)?.[0];
  if (!delimiter) return start;
  // Backslashes are literal here, so consumeString's escape handling does not apply.
  const close = source.indexOf(delimiter, start + delimiter.length);
  return close === -1 ? source.length : close + delimiter.length;
}

// What may come before a YAML block scalar indicator on its line: indentation,
// sequence or complex-key markers, a document start, a mapping key, then any tags or anchors.
const yamlBlockPrefix = /^( *)((?:[-?][ \t]+)*)(?:---[ \t]+)?(?:(.*:)[ \t]+)?((?:[!&][^ \t]*[ \t]+)*)$/;
// The header: | or >, then chomping and indentation indicators in either order.
const yamlBlockHeader = /[|>](?:[1-9][+-]?|[+-][1-9]?)?(?=[ \t]|\r|\n|$)/y;

function lineIndent(source, start) {
  let i = start;
  while (source[i] === ' ') i += 1;
  return i - start;
}

function nextLineStart(source, index) {
  let i = index;
  while (i < source.length && source[i] !== '\n' && source[i] !== '\r') i += 1;
  if (source[i] === '\r' && source[i + 1] === '\n') return i + 2;
  return i < source.length ? i + 1 : i;
}

function isBlankLine(source, start) {
  let i = start;
  while (source[i] === ' ' || source[i] === '\t') i += 1;
  return i >= source.length || source[i] === '\n' || source[i] === '\r';
}

// Returns null unless a YAML literal (|) or folded (>) block scalar starts at `start`.
// Otherwise returns where its header comment starts (if any), where the header line
// ends, and where the scalar content ends. Lines inside the content are data, even
// when they begin with #.
function consumeYamlBlockScalar(source, start) {
  let lineStart = start;
  while (lineStart > 0 && source[lineStart - 1] !== '\n' && source[lineStart - 1] !== '\r') lineStart -= 1;
  const prefix = yamlBlockPrefix.exec(source.slice(lineStart, start));
  if (!prefix) return null;

  yamlBlockHeader.lastIndex = start;
  const header = yamlBlockHeader.exec(source)?.[0];
  if (!header) return null;

  let i = start + header.length;
  while (source[i] === ' ' || source[i] === '\t') i += 1;
  const commentStart = source[i] === '#' ? i : -1;
  while (i < source.length && source[i] !== '\n' && source[i] !== '\r') {
    if (commentStart === -1) return null;
    i += 1;
  }
  const lineEnd = i;

  // The indentation of the node that owns the scalar: the key's column, or the column
  // of the last sequence entry marker, or (for a bare indicator) one less than the line's.
  const [, indent, markers, key] = prefix;
  let parentIndent = indent.length - 1;
  if (key !== undefined) parentIndent = indent.length + markers.length;
  else if (markers) parentIndent = indent.length + markers.trimEnd().length - 1;

  const explicit = header.match(/[1-9]/);
  let contentIndent = explicit ? parentIndent + Number(explicit[0]) : -1;
  let contentEnd = lineEnd;
  for (let line = nextLineStart(source, lineEnd); line < source.length; line = nextLineStart(source, line)) {
    if (isBlankLine(source, line)) continue;
    const width = lineIndent(source, line);
    if (contentIndent === -1) contentIndent = width > parentIndent ? width : Number.POSITIVE_INFINITY;
    if (width < contentIndent) break;
    contentEnd = nextLineStart(source, line);
  }
  // Content runs to the end of its last more-indented line; the line break there is kept.
  if (contentEnd > lineEnd) {
    let trimmed = contentEnd;
    if (source[trimmed - 1] === '\n') trimmed -= 1;
    if (source[trimmed - 1] === '\r') trimmed -= 1;
    contentEnd = trimmed;
  }
  return { commentStart, lineEnd, end: contentEnd };
}

function canStartJsxTag(source, index) {
  let previousIndex = index - 1;
  while (previousIndex >= 0 && /\s/.test(source[previousIndex])) previousIndex--;
  if (previousIndex < 0) return true;

  const previous = source[previousIndex];
  if (/[=([{,:;!?&|>]/.test(previous)) return true;

  let start = previousIndex;
  while (start >= 0 && /[\w$]/.test(source[start])) start--;
  const token = source.slice(start + 1, previousIndex + 1);
  return ["return", "yield", "throw", "case", "else", "default"].includes(token);
}

function looksLikeTypeScriptGenericArrow(source, start) {
  let cursor = start;
  while (cursor < source.length && /\s/.test(source[cursor])) cursor++;
  if (source[cursor] !== "(") return false;

  let depth = 0;
  let quote = "";
  for (; cursor < source.length; cursor++) {
    const char = source[cursor];
    if (quote) {
      if (char === "\\") cursor++;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "'" || char === '"' || char === String.fromCharCode(96)) {
      quote = char;
      continue;
    }
    if (char === "(") depth++;
    else if (char === ")") {
      depth--;
      if (depth === 0) {
        cursor++;
        while (cursor < source.length && /\s/.test(source[cursor])) cursor++;
        return source.startsWith("=>", cursor);
      }
    }
  }
  return false;
}

function consumeJsxTag(source, start) {
  if (source[start] !== "<") return null;

  let cursor = start + 1;
  let closing = false;
  if (source[cursor] === "/") {
    closing = true;
    cursor++;
  }

  if (source[cursor] === ">") {
    return { name: "", closing, selfClosing: false, end: cursor + 1 };
  }

  if (!/[A-Za-z_$]/.test(source[cursor] || "")) return null;
  const nameStart = cursor++;
  while (cursor < source.length && /[A-Za-z0-9_$:.-]/.test(source[cursor])) cursor++;
  if (cursor < source.length && !/[\s/>]/.test(source[cursor])) return null;
  const name = source.slice(nameStart, cursor);

  let quote = "";
  let braceDepth = 0;
  let angleDepth = 0;
  while (cursor < source.length) {
    const char = source[cursor];
    if (quote) {
      if (char === "\\") cursor++;
      else if (char === quote) quote = "";
      cursor++;
      continue;
    }
    if (char === "'" || char === '"' || char === String.fromCharCode(96)) {
      quote = char;
      cursor++;
      continue;
    }
    if (char === "{") {
      braceDepth++;
      cursor++;
      continue;
    }
    if (char === "}" && braceDepth > 0) {
      braceDepth--;
      cursor++;
      continue;
    }
    if (char === "<" && braceDepth === 0) {
      angleDepth++;
      cursor++;
      continue;
    }
    if (char === ">" && braceDepth === 0 && angleDepth > 0) {
      angleDepth--;
      cursor++;
      continue;
    }
    if (char === ">" && braceDepth === 0) {
      let previous = cursor - 1;
      while (previous >= nameStart && /\s/.test(source[previous])) previous--;
      return {
        name,
        closing,
        closingSlashIndex: closing ? start + 1 : -1,
        selfClosingSlashIndex: !closing && source[previous] === "/" ? previous : -1,
        selfClosing: !closing && source[previous] === "/",
        end: cursor + 1,
      };
    }
    cursor++;
  }

  return null;
}

function consumeJsxCommentContainer(source, start, preserveToolchain) {
  if (source[start] !== "{") return start;

  let cursor = start + 1;
  const skipWhitespace = () => {
    while (cursor < source.length && /\s/.test(source[cursor])) cursor++;
  };

  skipWhitespace();
  let foundComment = false;
  while (source.startsWith("/*", cursor)) {
    foundComment = true;
    const end = consumeBlockComment(source, cursor, "/*", "*/");
    // Let the normal scanner keep the directive and strip its neighbours.
    if (preserveToolchain && isToolchainDirective(source.slice(cursor, end))) return start;
    cursor = end;
    skipWhitespace();
  }

  return foundComment && source[cursor] === "}" ? cursor + 1 : start;
}

// An odd number of backslashes at the end joins a Makefile line to the next one.
function makefileLineContinues(line) {
  return /\\*$/.exec(line)[0].length % 2 === 1;
}

// Scans one physical line. `state` carries over continued lines: `kind` is "rule" or "assignment"
// once known, and `closing` holds the brackets still open in `$(...)` and `${...}`.
function scanMakefileLine(line, state) {
  let i = 0;
  while (i < line.length) {
    const char = line[i];
    if (char === '\\') {
      const count = /^\\+/.exec(line.slice(i))[0].length;
      // `\#` is a literal hash. After an even number of backslashes a comment starts, but removing
      // it could change what those backslashes mean, so the line stays as it is.
      if (count % 2 === 0 && line[i + count] === '#') return { text: line, next: 'keep' };
      i += count + count % 2;
      continue;
    }
    if (char === '$') {
      if (line[i + 1] === '$') {
        i += 2;
        continue;
      }
      if (line[i + 1] === '(' || line[i + 1] === '{') {
        state.closing.push(line[i + 1] === '(' ? ')' : '}');
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }
    if (state.closing.length) {
      const closing = state.closing[state.closing.length - 1];
      if (char === closing) state.closing.pop();
      else if (char === (closing === ')' ? '(' : '{')) state.closing.push(closing);
      i += 1;
      continue;
    }
    if (char === '#') return { text: line.slice(0, i), next: 'remove' };
    // The text after `target: prerequisites ;` is a recipe.
    if (char === ';' && state.kind === 'rule') return { text: line, next: 'keep' };
    if (!state.kind && (char === '=' || char === ':')) {
      state.kind = /^:{0,3}=/.test(line.slice(i)) ? 'assignment' : 'rule';
    }
    i += 1;
  }
  return { text: line, next: 'scan' };
}

function stripMakefile(source, preserveLicense = false) {
  const output = [];
  const parts = source.split(/(\r\n|\r|\n)/);
  let recipePrefix = '\t';
  let defineDepth = 0;
  // What a continued line does with the next one: scan it, keep it (recipes) or remove it (comments).
  let next = '';
  let state = null;
  for (let index = 0; index < parts.length; index += 2) {
    const line = parts[index];
    let text = line;
    if (next === 'remove') {
      text = '';
    } else if (next !== 'keep') {
      if (!next) {
        state = { kind: '', closing: [] };
        const isDefine = /^ *(?:(?:override|export|private)[ \t]+)*define[ \t]+(?![:?+!]*=)/.test(line);
        if (defineDepth && isDefine) defineDepth += 1;
        else if (defineDepth && /^ *endef(?![^\s#])/.test(line)) defineDepth -= 1;
        else if (isDefine) defineDepth = 1;
        // The body of a define is text; only its first and last lines can have comments.
        if (defineDepth > 1 || (defineDepth && !isDefine)) {
          output.push(line, parts[index + 1] ?? '');
          continue;
        }
        const prefix = /^ *\.RECIPEPREFIX[ \t]*:{0,3}\??=[ \t]*(\S?)/.exec(line);
        if (prefix) recipePrefix = prefix[1] || '\t';
      }
      if (!next && (line[0] === '\t' || line[0] === recipePrefix)) next = 'keep';
      else ({ text, next } = scanMakefileLine(line, state));
    }
    if (preserveLicense && !next && /^\s*#/.test(line) && isLicenseComment(line)) text = line;
    output.push(text, parts[index + 1] ?? '');
    if (!makefileLineContinues(line)) next = '';
  }
  return output.join('');
}

// Go reserves "//go:" for its tools. No space may follow the slashes.
const goDirective = /^\/\/go:[a-z][a-z0-9_]*(?!\S)/;
const goBuildLine = /^\/\/\s*\+build(?!\S)/;

// Go reads "+build" lines only at the top of the file, among line comments, and above a blank
// line. Returns the end of the last such blank line. Keeping a later "+build" line could turn
// it on, since the comments around it go away.
function goBuildLinesEnd(source) {
  let end = 0;
  for (let start = 0; start < source.length;) {
    const newline = source.indexOf('\n', start);
    const next = newline === -1 ? source.length : newline + 1;
    const line = source.slice(start, next).trim();
    if (!line) end = next;
    else if (!line.startsWith('//')) break;
    start = next;
  }
  return end;
}

function isGoDirective(source, start, end, buildLinesEnd) {
  const lineStart = source.lastIndexOf('\n', start - 1) + 1;
  // \s also matches the byte order mark, which Go skips.
  if (/\S/.test(source.slice(lineStart, start))) return false;
  const comment = source.slice(start, end);
  return goDirective.test(comment) || (start < buildLinesEnd && goBuildLine.test(comment));
}

// Preserve recognised JavaScript and CSS source-map references.
const sourceMapDirective = /^(?:\/\/[#@]\s*sourceMappingURL=\S+\s*|\/\*[#@]\s*sourceMappingURL=\S+\s*\*\/)$/;

// The system reads the interpreter of a script from its first line. A byte order mark may come before it.
const shebang = /^\uFEFF?#![ \t]*\/[^\r\n]*/;

// Markdown fenced code blocks and inline code spans must survive untouched so
// comment-looking text inside them is never treated as prose.
function markdownFenceStart(source, start) {
  if (start > 0 && source[start - 1] !== '\n') return null;
  const rest = source.slice(start);
  const open = /^ {0,3}(`{3,}|~{3,})/.exec(rest);
  if (!open) return null;
  const marker = open[1][0];
  const length = open[1].length;
  const firstBreak = rest.indexOf('\n');
  if (firstBreak === -1) return { end: source.length };
  const closing = new RegExp('^ {0,3}' + marker + '{' + length + ',}[ \\t]*\\r?$');
  let pos = firstBreak + 1;
  while (pos <= rest.length) {
    const lineBreak = rest.indexOf('\n', pos);
    const line = rest.slice(pos, lineBreak === -1 ? rest.length : lineBreak);
    if (closing.test(line)) {
      return { end: start + (lineBreak === -1 ? rest.length : lineBreak + 1) };
    }
    if (lineBreak === -1) break;
    pos = lineBreak + 1;
  }
  return { end: source.length };
}

function markdownCodeSpanEnd(source, start) {
  let run = 1;
  while (source[start + run] === '`') run += 1;
  let i = start + run;
  while (i < source.length) {
    if (source[i] === '\n' && (source[i + 1] === '\n' || (source[i + 1] === '\r' && source[i + 2] === '\n'))) break;
    if (source[i] === '`') {
      let closeRun = 1;
      while (source[i + closeRun] === '`') closeRun += 1;
      if (closeRun === run) return i + closeRun;
      i += closeRun;
      continue;
    }
    i += 1;
  }
  return -1;
}


// Clearly defined licence-comment forms kept only with { preserveLicense: true }:
// SPDX tags, copyright notices, "Licensed under ... License", @license/@preserve/
// @copyright tags, and bang comments such as /*! ... */. A passing mention of the
// word "license" or "copyright" is not enough.
const licenseCommentPatterns = [
  /\bSPDX-(?:License-Identifier|FileCopyrightText|FileContributor)\s*:/i,
  /\bcopyright[ \t]*(?:\(c\)|©|\d{4})|©[ \t]*\d{4}/i,
  /\blicensed under[ \t]+(?:the[ \t]+)?[\w.+-]+(?:[ \t]+[\w.+-]+){0,4}?[ \t]+licen[cs]e\b/i,
  /@(?:license|preserve|copyright)\b/i,
];
export function isLicenseComment(comment) {
  if (/^(?:\/\*+!|<!--!|\/\*!)/.test(comment)) return true;
  return licenseCommentPatterns.some((pattern) => pattern.test(comment));
}

function isTypeScriptDirective(comment) {
  return /^\/\/[ \t]*@ts-(?:check|nocheck)[ \t]*$/.test(comment)
    || /^\/\/[ \t]*@ts-(?:ignore|expect-error)(?:(?:[ \t]+|:[ \t]?).*)?$/.test(comment);
}

// Explicit allowlist for build and coverage comments in JavaScript/TypeScript.
// It is intentionally opt-in: ordinary comments and unknown directives are stripped.
const toolchainDirectivePatterns = [
  /^\s*[#@]__PURE__\s*$/,
  /^\s*[#@]__NO_SIDE_EFFECTS__\s*$/,
  /^\s*@vite-ignore\s*$/,
  /^\s*@vite-env-only\s*$/,
  /^\s*webpack(?:ChunkName|Mode|Prefetch|Preload|FetchPriority|Include|Exclude|Exports|Ignore|Fallback)\s*:\s*[\s\S]+$/i,
  /^\s*(?:istanbul|c8|v8)\s+ignore\s+(?:next|file|if|else)\b[\s\S]*$/i,
];
function isToolchainDirective(comment) {
  let body;
  if (comment.startsWith('//')) body = comment.slice(2);
  else if (comment.startsWith('/*') && comment.endsWith('*/')) body = comment.slice(2, -2);
  else return false;
  return toolchainDirectivePatterns.some(pattern => pattern.test(body));
}

function stripRMarkdownCarriageReturn(line) {
  return line.endsWith(String.fromCharCode(13)) ? line.slice(0, -1) : line;
}

function rMarkdownFrontMatterEnd(source) {
  const firstLineEnd = source.indexOf('\n');
  const firstLine = stripRMarkdownCarriageReturn(source.slice(0, firstLineEnd === -1 ? source.length : firstLineEnd));
  if (firstLine.trim() !== '---') return 0;
  if (firstLineEnd === -1) return source.length;

  let position = firstLineEnd + 1;
  while (position < source.length) {
    const lineEnd = source.indexOf('\n', position);
    const line = stripRMarkdownCarriageReturn(source.slice(position, lineEnd === -1 ? source.length : lineEnd)).trim();
    if (line === '---' || line === '...') return lineEnd === -1 ? source.length : lineEnd + 1;
    if (lineEnd === -1) break;
    position = lineEnd + 1;
  }
  return source.length;
}

function isRMarkdownClosingFence(line, marker, markerLength) {
  const value = stripRMarkdownCarriageReturn(line);
  let indent = 0;
  while (value[indent] === ' ') indent += 1;
  if (indent > 3) return false;
  let count = 0;
  while (value[indent + count] === marker) count += 1;
  if (count < markerLength) return false;
  const trailing = value.slice(indent + count);
  return Array.from(trailing).every((character) => character === ' ' || character === '\t');
}

function rMarkdownFence(source, start) {
  if (start > 0 && source[start - 1] !== '\n') return null;
  const openerEnd = source.indexOf('\n', start);
  if (openerEnd === -1) return null;
  const openerLine = stripRMarkdownCarriageReturn(source.slice(start, openerEnd));
  let indent = 0;
  while (openerLine[indent] === ' ') indent += 1;
  if (indent > 3) return null;

  const marker = openerLine[indent];
  if (marker !== String.fromCharCode(96) && marker !== '~') return null;
  let markerLength = 0;
  while (openerLine[indent + markerLength] === marker) markerLength += 1;
  if (markerLength < 3) return null;

  const info = openerLine.slice(indent + markerLength).trim().toLowerCase();
  const isRChunk = info === '{r}' || info.startsWith('{r ') || info.startsWith('{r\t') || info.startsWith('{r,');
  let position = openerEnd + 1;

  while (position <= source.length) {
    const lineEnd = source.indexOf('\n', position);
    const line = source.slice(position, lineEnd === -1 ? source.length : lineEnd);
    if (isRMarkdownClosingFence(line, marker, markerLength)) {
      return {
        isRChunk,
        bodyStart: openerEnd + 1,
        closeStart: position,
        end: lineEnd === -1 ? source.length : lineEnd + 1,
        closed: true,
      };
    }
    if (lineEnd === -1) break;
    position = lineEnd + 1;
  }

  return { isRChunk, bodyStart: openerEnd + 1, closeStart: source.length, end: source.length, closed: false };
}

function stripRMarkdown(code, options) {
  const output = [];
  const hasBom = code.charCodeAt(0) === 0xFEFF;
  const source = code.slice(hasBom ? 1 : 0);
  if (hasBom) output.push(code[0]);
  let cursor = rMarkdownFrontMatterEnd(source);
  if (cursor) output.push(source.slice(0, cursor));

  while (cursor < source.length) {
    const fence = rMarkdownFence(source, cursor);
    if (fence) {
      if (!fence.closed) {
        output.push(source.slice(cursor));
        break;
      }
      if (fence.isRChunk) {
        output.push(source.slice(cursor, fence.bodyStart));
        output.push(stripComments(source.slice(fence.bodyStart, fence.closeStart), 'r', options));
        output.push(source.slice(fence.closeStart, fence.end));
      } else {
        output.push(source.slice(cursor, fence.end));
      }
      cursor = fence.end;
      continue;
    }

    const lineEnd = source.indexOf('\n', cursor);
    const end = lineEnd === -1 ? source.length : lineEnd + 1;
    output.push(source.slice(cursor, end));
    cursor = end;
  }

  return output.join('');
}

export function stripComments(code,language='generic',options={}){
  const preserveLicense=Boolean(options?.preserveLicense);
  if(typeof code!=='string'||code.length===0)return code;
  const profile=resolveLanguage(language),output=[];
  // Comment delimiters are immutable language metadata. Sort them once per input,
  // not once for every source character scanned.
  const blockDelimiters = profile.block.slice().sort((a,b)=>b[0].length-a[0].length);
  const preserveToolchain=Boolean(options?.preserveToolchainDirectives) && (profile===profiles.javascript||profile===profiles.typescript);
  if (profile.line.includes('#') || profile === profiles.javascript || profile === profiles.typescript || profile === profiles.erlang) {
    const line = shebang.exec(code);
    if (line) return line[0] + stripComments(code.slice(line[0].length), language, options);
  }
  if (profile.rMarkdown) return stripRMarkdown(code, options);
  if(profile.makefile)return stripMakefile(code, preserveLicense);
  const lineTerminator=profile.unicodeLineTerminators?/[\r\n\u2028\u2029]/:/[\r\n]/;
  const shellHeredocs = profile === profiles.shell ? [] : null;
  let arithmeticDepth = 0;
  let mysqlDollars = false;
  let customValueEnd = -1;
  const blockState = { chunk: 0, blocks: [], declarationBlocks: 0, interpolation: 0, parens: 0, mapKeys: profile.mapKeys, prelude: "", quote: "", escape: false, opaque: new Set(), quotes: profile.strings || [], ruleList: ruleListAtRules[profile.name] || null };
  const tripleStrings=profile.graphqlBlockStrings?['"""']:profile.triple?['"""',"'''"]:[];
  const isJsxProfile = profile === profiles.javascript || profile === profiles.typescript;
  const jsxTags = [];
  const jsxExpressions = [];
  const jsxTagSlashes = new Set();
  let jsxTagEnd = -1;
  let commonLispCommentEnd = -1;
  const goBuildEnd = profile.goDirectives ? goBuildLinesEnd(code) : 0;
  let i=0;
  if (profile.swiftToolsVersion) {
    const directive = swiftToolsVersion.exec(code);
    if (directive) {
      output.push(directive[0]);
      i = directive[0].length;
    }
  }
  while(i<code.length){
    if (profile.markdownCode) {
      const fence = markdownFenceStart(code, i);
      if (fence) { output.push(code.slice(i, fence.end)); i = fence.end; continue; }
      if (code[i] === '`') {
        const spanEnd = markdownCodeSpanEnd(code, i);
        if (spanEnd > i) { output.push(code.slice(i, spanEnd)); i = spanEnd; continue; }
      }
    }
    if (profile.commonLisp) {
      // Characters such as #\; and escapes such as \| are not delimiters.
      const escape = code.startsWith('#\\', i) ? 3 : code[i] === '\\' ? 2 : 0;
      if (escape) {
        output.push(code.slice(i, i + escape));
        i += escape;
        continue;
      }
      if (startsCommonLispComment(code, i, commonLispCommentEnd)) {
        const end = consumeBlockComment(code, i, '#|', '|#', true, -1);
        if (end === -1) {
          output.push(code.slice(i));
          break;
        }
        if (preserveLicense && isLicenseComment(code.slice(i, end))) output.push(code.slice(i, end));
        else appendLineBreaks(code, i, end, output);
        i = commonLispCommentEnd = end;
        continue;
      }
      if (code.startsWith('#|', i)) {
        output.push('#');
        i += 1;
        continue;
      }
    }
    if (isJsxProfile && jsxTagEnd !== -1 && i >= jsxTagEnd) jsxTagEnd = -1;
    if (profile.cmake && code.startsWith('#[', i)) {
      const end = consumeBracketArgument(code, i, true);
      if (end > i) {
        if (preserveLicense && isLicenseComment(code.slice(i, end))) output.push(code.slice(i, end));
        else appendLineBreaks(code, i, end, output);
        i = end;
        continue;
      }
    }
    if (profile.cmake && code[i] === '[') {
      const end = consumeBracketArgument(code, i);
      if (end > i) {
        output.push(code.slice(i, end));
        i = end;
        continue;
      }
    }
    if (profile.rubyPercentLiterals && code[i] === '%') {
      const end = consumeRubyPercentLiteral(code, i);
      if (end > i) {
        output.push(code.slice(i, end));
        i = end;
        continue;
      }
    }
    if (profile.elixirSigils && code[i] === '~') {
      const end = consumeElixirSigil(code, i);
      if (end > i) {
        output.push(code.slice(i, end));
        i = end;
        continue;
      }
    }
    if (profile === profiles.dotenv && code[i] === '=') {
      const end = consumeDotenvValue(code, i + 1);
      output.push(code.slice(i, end));
      i = end;
      continue;
    }
    if (profile.fish && code[i] === '\\') {
      const end = i + (code.startsWith('\r\n', i + 1) ? 3 : 2);
      output.push(code.slice(i, end));
      i = end;
      continue;
    }
    if (shellHeredocs) {
      if (code[i] === '\\') {
        const end = i + (code.startsWith('\r\n', i + 1) ? 3 : 2);
        output.push(code.slice(i, end));
        i = end;
        continue;
      }
      // Within ((...)) and $((...)), << is an arithmetic shift.
      if (code[i] === '(' && (arithmeticDepth || code[i + 1] === '(')) arithmeticDepth += 1;
      if (code[i] === ')' && arithmeticDepth) arithmeticDepth -= 1;
      if (!arithmeticDepth && code.startsWith('<<', i)) {
        const opening = shellHeredocOpening(code, i);
        if (opening) {
          shellHeredocs.push(opening);
          output.push(code.slice(i, opening.end));
          i = opening.end;
          continue;
        }
      }
      // Finish scanning the command (including any comment) before reading the bodies.
      if (shellHeredocs.length && (code[i] === '\r' || code[i] === '\n')) {
        const end = consumeShellHeredocs(code, i, shellHeredocs);
        shellHeredocs.length = 0;
        output.push(code.slice(i, end));
        i = end;
        continue;
      }
    }
    // Only inspect complete lines reached outside strings and comments.
    if (profile.dollarQuotes && (i === 0 || code[i - 1] === '\n' || code[i - 1] === '\r')) {
      delimiterCommand.lastIndex = i;
      const command = delimiterCommand.exec(code);
      if (command && (mysqlDollars || command[1] === '$$')) {
        mysqlDollars = command[1] === '$$';
        output.push(command[0]);
        i += command[0].length;
        continue;
      }
    }
    if (profile.yamlBlockScalars && (code[i] === '|' || code[i] === '>')) {
      const scalar = consumeYamlBlockScalar(code, i);
      if (scalar) {
        output.push(code.slice(i, scalar.commentStart === -1 ? scalar.lineEnd : scalar.commentStart));
        output.push(code.slice(scalar.lineEnd, scalar.end));
        i = scalar.end;
        continue;
      }
    }
    if (profile.nixStrings && code.startsWith("''", i)) {
      const end = consumeNixIndentedString(code, i);
      output.push(code.slice(i, end));
      i = end;
      continue;
    }
    if (profile.javaTextBlocks && code.startsWith('"""', i)) {
      const end = consumeJavaTextBlock(code, i);
      output.push(code.slice(i, end));
      i = end;
      continue;
    }
    if (profile.powerShellHereStrings && code[i] === '@') {
      const end = consumePowerShellHereString(code, i);
      if (end > i) {
        output.push(code.slice(i, end));
        i = end;
        continue;
      }
    }
    if (profile.csharpStrings && (code[i] === '$' || code[i] === '@' || code[i] === '"')) {
      const end = consumeCSharpString(code, i);
      if (end > i) {
        output.push(code.slice(i, end));
        i = end;
        continue;
      }
    }
    if (profile.cppRaw && /[RuUL]/.test(code[i])) {
      const end = consumeCppRawString(code, i);
      if (end > i) {
        output.push(code.slice(i, end));
        i = end;
        continue;
      }
    }
    if (profile.swiftRaw && code[i] === '#') {
      const end = consumeSwiftRawString(code, i);
      output.push(code.slice(i, end));
      i = end;
      continue;
    }
    if (profile.scalaTriple && code.startsWith('"""', i)) {
      const close = code.indexOf('"""', i + 3);
      const end = close === -1 ? code.length : close + 3;
      output.push(code.slice(i, end));
      i = end;
      continue;
    }
    if (profile.rawTriple && code.startsWith('"""', i)) {
      // Kotlin backslashes are literal. Extra quotes before the closing three are content.
      const close = code.indexOf('"""', i + 3);
      let end = close === -1 ? code.length : close + 3;
      while (code[end] === '"') end++;
      output.push(code.slice(i, end));
      i = end;
      continue;
    }
    if (profile.pythonFStrings && (code[i] === '"' || code[i] === "'")) {
      const opening = pythonFStringOpening(code, i);
      if (opening) {
        const end = consumePythonFString(code, i, opening);
        output.push(code.slice(i, end));
        i = end;
        continue;
      }
    }
    const triple=tripleStrings.find(d=>code.startsWith(d,i));
    if (triple) {
      const raw = profile === profiles.dart && (code[i - 1] === 'r' || code[i - 1] === 'R')
        && !isIdentifierChar(code[i - 2]);
      let end;
      if (raw) {
        // A backslash immediately before a raw closing delimiter is literal.
        const close = code.indexOf(triple, i + triple.length);
        end = close === -1 ? code.length : close + triple.length;
      } else {
        end = consumeString(code, i, triple);
      }
      output.push(code.slice(i, end));
      i = end;
      continue;
    }
    if (profile.hclTemplates && (code[i] === '"' || code[i] === '<')) {
      const end = consumeHclTemplate(code, i);
      if (end > i) {
        output.push(code.slice(i, end));
        i = end;
        continue;
      }
    }
    if(profile.dockerHeredoc&&code.startsWith('<<',i)){const end=consumeDockerHeredoc(code,i);if(end>i){output.push(code.slice(i,end));i=end;continue;}}
    if(profile.heredoc&&code.startsWith('<<<',i)){const end=consumeHeredoc(code,i);if(end>i){output.push(code.slice(i,end));i=end;continue;}}
    if (profile.rustRaw && (code[i] === 'r' || code[i] === 'b')) {
      const end = consumeRustRawString(code, i);
      if (end > i) {
        output.push(code.slice(i, end));
        i = end;
        continue;
      }
    }
    if (profile.rustLifetimes && code[i] === "'") {
      const end = consumeRustLifetime(code, i);
      if (end > i) {
        output.push(code.slice(i, end));
        i = end;
        continue;
      }
    }
    if (profile.templateLiterals && code[i] === '`') {
      i = stripTemplateLiteral(code, i, output, preserveToolchain);
      continue;
    }
    const interpolation = i < customValueEnd && code.startsWith('#{', i) && profile.interpolatedStrings;
    if (profile.cssUrls && (interpolation || code[i] === '\\' || code[i] === 'u' || code[i] === 'U')) {
      const token = readStylesheetToken(code, i, profile);
      if (token) {
        blockState.opaque.add(output.length);
        output.push(token.text);
        i = token.end;
        continue;
      }
    }
    // An escaped quote outside a string cannot start a string.
    if (profile.cssUrls && code[i] === '\\') {
      output.push(code.slice(i, i + 2));
      i += 2;
      continue;
    }
    // Match the value-boundary scan. A delimiter inside an interpolation
    // comment cannot start a separate comment in the surrounding stylesheet.
    if (i < customValueEnd && (code.startsWith('#{', i) || code.startsWith('@{', i))) {
      blockState.opaque.add(output.length);
      const end = interpolationEnd(code, i + 1);
      output.push(code.slice(i, end));
      i = end;
      continue;
    }
    // Inside a custom property value, a quote that does not close before the value ends is text.
    if (i < customValueEnd && (code[i] === '"' || code[i] === "'") && consumeString(code, i, code[i]) > customValueEnd) {
      output.push(code[i]);
      i += 1;
      continue;
    }
    if (profile.strings.includes(code[i])) {
      const end = profile.tomlStrings ? consumeTomlString(code, i) : profile.interpolatedStrings ? consumeInterpolatedString(code, i, code[i]) : consumeString(code, i, code[i]);
      if (profile.cssUrls) blockState.opaque.add(output.length);
      output.push(code.slice(i, end));
      i = end;
      continue;
    }
    if(profile.dollarQuotes&&!mysqlDollars&&code[i]==='$'){
      const end=consumeDollarQuote(code,i);
      if(end>i){output.push(code.slice(i,end));i=end;continue;}
    }
    if(profile.regex&&!(isJsxProfile&&jsxTagSlashes.has(i))&&code[i]==='/'&&code[i+1]!=='/'&&code[i+1]!=='*'&&looksLikeRegexStart(code,i)){const end=consumeRegex(code,i);output.push(code.slice(i,end));i=end;continue;}
    if (isJsxProfile && jsxTagEnd === -1 && code[i] === "<") {
      const tag = consumeJsxTag(code, i);
      if (tag && (jsxTags.length > 0 || (canStartJsxTag(code, i) && !(profile === profiles.typescript && looksLikeTypeScriptGenericArrow(code, tag.end))))) {
        if (tag.closingSlashIndex >= 0) jsxTagSlashes.add(tag.closingSlashIndex);
        if (tag.selfClosingSlashIndex >= 0) jsxTagSlashes.add(tag.selfClosingSlashIndex);
        if (tag.closing) {
          const matchingTag = jsxTags.lastIndexOf(tag.name);
          if (matchingTag >= 0) jsxTags.length = matchingTag;
        } else if (!tag.selfClosing) {
          jsxTags.push(tag.name);
        }
        jsxTagEnd = tag.end;
      }
    }
    if (isJsxProfile && jsxTagEnd === -1 && code[i] === "{") {
      const expression = jsxExpressions[jsxExpressions.length - 1];
      const canRemoveJsxComment =
        jsxTags.length > 0 &&
        (!expression || jsxTags.length > expression.jsxDepth);
      if (canRemoveJsxComment) {
        const end = consumeJsxCommentContainer(code, i, preserveToolchain);
        if (end > i) {
          if (preserveLicense && isLicenseComment(code.slice(i, end))) output.push(code.slice(i, end));
          else appendLineBreaks(code, i, end, output, profile.unicodeLineTerminators);
          i = end;
          continue;
        }
      }
      if (jsxTags.length > 0) {
        if (expression && jsxTags.length === expression.jsxDepth) {
          expression.depth++;
        } else {
          jsxExpressions.push({ jsxDepth: jsxTags.length, depth: 1 });
        }
      }
    }
    if (isJsxProfile && jsxTagEnd === -1 && code[i] === "}" && jsxExpressions.length > 0) {
      const expression = jsxExpressions[jsxExpressions.length - 1];
      expression.depth--;
      if (expression.depth === 0) jsxExpressions.pop();
    }
    if (profile.cssUrls && code.startsWith('--', i) && i >= customValueEnd && trackCssContext(output, blockState)) {
      const end = customPropertyValueEnd(code, i, lastSignificant(output), profile);
      if (end > i) customValueEnd = end;
    }
    if (profile.cssUrls && code.startsWith('//', i) && code[i - 1] === ':' && outputFollowsUrlScheme(output, blockState, code, i + 2)) {
      const end = bareUrlEnd(code, i);
      blockState.opaque.add(output.length);
      output.push(code.slice(i, end));
      i = end;
      continue;
    }
    if (profile.cssUrls && i < customValueEnd && code.startsWith('//', i)) {
      output.push('//');
      i += 2;
      continue;
    }
    if (profile.haskellPragmas && code.startsWith('{-#', i)) {
      const end = consumeBlockComment(code, i, '{-', '-}', true);
      const comment = code.slice(i, end);
      if (haskellPragma.test(comment)) {
        output.push(comment);
        i = end;
        continue;
      }
    }
    if (profile.fixedFormat && (i === 0 || code[i - 1] === '\n' || code[i - 1] === '\r')) {
      const indicator = code[i + profile.fixedFormat.indicatorColumn];
      if (indicator && profile.fixedFormat.markers.includes(indicator)) {
        // Fixed-format comment record: '*' or '/' in the indicator column
        // (column 7) marks the whole line as a comment. Drop the record,
        // keep the line break so record sequence stays stable.
        let end = i;
        while (end < code.length && !lineTerminator.test(code[end])) end += 1;
        if (preserveLicense && isLicenseComment(code.slice(i, end))) output.push(code.slice(i, end));
        i = end;
        continue;
      }
    }
    if (profile.pythonDirectives && code[i] === '#') {
      const end = lineEnd(code, i);
      output.push(preserveLicense && isLicenseComment(code.slice(i, end)) ? code.slice(i, end) : pythonDirectives(code.slice(i, end)));
      i = end;
      continue;
    }
    let matched=false;
    for(const [opening,closing] of blockDelimiters){
      if(!code.startsWith(opening,i))continue;
      const end=consumeBlockComment(code,i,opening,closing,profile.nestedBlock===opening);
      if ((profile.sourceMaps && sourceMapDirective.test(code.slice(i, end))) ||
          (preserveLicense && isLicenseComment(code.slice(i, end))) ||
          (preserveToolchain && isToolchainDirective(code.slice(i, end)))) {
        output.push(code.slice(i, end));
      } else {
        appendLineBreaks(code, i, end, output, profile.unicodeLineTerminators);
        // A block comment can separate identifiers or parts of numeric literals.
        if (profile.blockCommentsSeparateTokens &&
            /[\w.+-]/.test(output.at(-1)?.slice(-1) ?? '') &&
            /[\w.+-]/.test(code[end] ?? '')) output.push(' ');
      }
      i = end;
      matched = true;
      break;
    }
    if(matched)continue;
    let lineMarker=matchesLineMarker(code,i,profile.line);
    if (lineMarker && profile === profiles.shell && i > 0 && !/[ \t\r\n]/.test(code[i - 1]) && !';|&(){}<>'.includes(code[i - 1])) {
      lineMarker = '';
    }
    if (lineMarker && profile.wholeLineComments) {
      const lineStart = Math.max(code.lastIndexOf('\n', i - 1), code.lastIndexOf('\r', i - 1)) + 1;
      if (!/^[ \t]*$/.test(code.slice(lineStart, i))) lineMarker = '';
      if (lineMarker && profile.continuationAwareWholeLineComments && isContinuedPropertiesLine(code, lineStart)) lineMarker = '';
    }
    if(lineMarker){let end=i+lineMarker.length;while(end<code.length&&!lineTerminator.test(code[end]))end+=1;const comment=code.slice(i,end);if((profile.typescriptDirectives&&isTypeScriptDirective(comment))||(profile.goDirectives&&isGoDirective(code,i,end,goBuildEnd))||(profile.sourceMaps&&sourceMapDirective.test(comment))||(preserveLicense&&isLicenseComment(comment))||(preserveToolchain&&isToolchainDirective(comment)))output.push(comment);i=end;continue;}
    if(profile.keywordLine){const keyword=profile.keywordLine.find(item=>keywordCommentStart(code,i,item));if(keyword){let end=i+keyword.length;while(end<code.length&&!/\r|\n/.test(code[end]))end+=1;if(preserveLicense&&isLicenseComment(code.slice(i,end)))output.push(code.slice(i,end));i=end;continue;}}
    output.push(code[i]);i+=1;
  }
  return output.join('');
}

export function countRemovedComments(original,stripped){if(original===stripped)return 0;return Math.max(0,original.length-stripped.length);}

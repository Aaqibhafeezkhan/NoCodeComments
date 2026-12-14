import { resolveLanguage } from './languages.js';

function isIdentifierChar(char){return Boolean(char)&&/[\w$]/.test(char);}
function previousSignificant(source,index){let i=index-1;while(i>=0&&/\s/.test(source[i]))i-=1;return i>=0?source[i]:'';}

function isControlFlowCloseParen(source,index){let depth=0,openIndex=-1;for(let i=index-1;i>=0;i--){if(source[i]===')')depth++;else if(source[i]==='('){depth--;if(depth===0){openIndex=i;break;}}}if(openIndex===-1)return false;let end=openIndex-1;while(end>=0&&/\s/.test(source[end]))end--;let start=end;while(start>=0&&/[\w$]/.test(source[start]))start--;if(start>=0&&/[.?]/.test(source[start]))return false;return ['if','while','for','with','switch','catch'].includes(source.slice(start+1,end+1));}

function looksLikeRegexStart(source,index){const previous=previousSignificant(source,index);if(!previous)return true;let previousIndex=index-1;while(previousIndex>=0&&/\s/.test(source[previousIndex]))previousIndex--;if((source[previousIndex]==='+'&&source[previousIndex-1]==='+')||(source[previousIndex]==='-'&&source[previousIndex-1]==='-'))return false;if(previous===')'&&isControlFlowCloseParen(source,index))return true;let end=index-1;while(end>=0&&/\s/.test(source[end]))end--;let start=end;while(start>=0&&/[\w$]/.test(source[start]))start--;const previousToken=source.slice(start+1,end+1);const isMemberProperty=source[start]==='.';if(!isMemberProperty&&['return','throw','case','delete','void','typeof','yield','await','else','do'].includes(previousToken))return true;return /[=(:,[!&|?{};+\-*%^~<>]/.test(previous);}

function keywordCommentStart(source,index,keyword){if(source.slice(index,index+keyword.length).toUpperCase()!==keyword)return false;const before=source[index-1],after=source[index+keyword.length];return!isIdentifierChar(before)&&!isIdentifierChar(after);}
function consumeString(source,start,delimiter){let i=start+delimiter.length;while(i<source.length){if(source.startsWith(delimiter,i))return i+delimiter.length;if(source[i]==='\\')i+=2;else i+=1;}return source.length;}
function consumeBlockComment(source,start,opening,closing){let i=start+opening.length;let depth=1;const nested=['/*','{-','/+','#=','#['].includes(opening);while(i<source.length){if(nested&&source.startsWith(opening,i)){depth+=1;i+=opening.length;continue;}if(source.startsWith(closing,i)){depth-=1;i+=closing.length;if(depth===0)return i;continue;}i+=1;}return source.length;}
function appendLineBreaks(source,start,end,output){const removed=source.slice(start,end);const breaks=removed.match(/\r\n|\r|\n/g);if(breaks)output.push(breaks.join(''));}
function matchesLineMarker(source,index,markers){for(const marker of markers.slice().sort((a,b)=>b.length-a.length))if(source.startsWith(marker,index))return marker;return'';}
function consumeRegex(source,start){let i=start+1,inClass=false;while(i<source.length){if(source[i]==='\\'){i+=2;continue;}if(source[i]==='[')inClass=true;if(source[i]===']')inClass=false;if(source[i]==='/'&&!inClass){i+=1;while(/[a-z]/i.test(source[i]||''))i+=1;break;}if(/\r|\n/.test(source[i]))break;i+=1;}return i;}

const heredocOpening = /<<<[ \t]*(?:"([A-Za-z_\u0080-\uFFFF][\w\u0080-\uFFFF]*)"|'([A-Za-z_\u0080-\uFFFF][\w\u0080-\uFFFF]*)'|([A-Za-z_\u0080-\uFFFF][\w\u0080-\uFFFF]*))[ \t]*\r?\n/y;

function consumeHeredoc(source, start) {
  // PHP heredoc and nowdoc bodies are string content: comment markers inside
  // them are text, so the whole block is copied through untouched.
  heredocOpening.lastIndex = start;
  const opening = heredocOpening.exec(source);
  if (!opening) return start;
  const label = opening[1] || opening[2] || opening[3];
  const bodyStart = start + opening[0].length;
  const interpolating = !opening[2];  // <<<'EOT' is a nowdoc, so nothing in it interpolates
  // PHP 7.3+ allows the closing identifier to be indented. A line may hold the
  // closing label as plain text though: an interpolated heredoc can contain
  // `{$values['` ... `EOT;` ... `']}`, and a raw line scan would end the block
  // inside that expression and strip what follows as a comment (#51). So the
  // label only closes the heredoc at a line start outside an interpolation.
  let i = bodyStart;
  let depth = 0;   // open {$...} / ${...} expressions
  let quote = '';  // a quoted string inside such an expression, newlines included
  while (i < source.length) {
    const atLineStart = i === bodyStart || source[i - 1] === '\n';
    if (atLineStart && depth === 0 && !quote) {
      let end = i;
      while (source[end] === ' ' || source[end] === '\t') end += 1;
      if (source.startsWith(label, end)) {
        const after = source[end + label.length];
        if (after === undefined || !/[A-Za-z0-9_\u0080-\uFFFF]/.test(after)) return end + label.length;
      }
    }
    // A nested heredoc or nowdoc inside an interpolation is string content of
    // its own: a `}` in it does not close the outer expression, and a line that
    // looks like the outer label does not end the outer heredoc (#60).
    // Only inside an open interpolation: at depth 0 a `<<<` is plain heredoc
    // text, and recursing there would swallow the outer terminator (#60).
    if (interpolating && depth > 0 && source.startsWith('<<<', i)) {
      const nested = consumeHeredoc(source, i);
      if (nested > i) { i = nested; continue; }
    }
    const char = source[i];
    if (depth === 0) {
      // A backslash escapes the next character, so `\{$` is not interpolation.
      if (interpolating && char === '\\') { i += 2; continue; }
      const next = source[i + 1];
      if (interpolating && ((char === '{' && next === '$') || (char === '$' && next === '{'))) {
        depth = 1; i += 2; continue;
      }
      i += 1; continue;
    }
    if (quote) {
      if (char === '\\') { i += 2; continue; }
      if (char === quote) quote = '';
      i += 1; continue;
    }
    // A backtick command is quoted content too: a `}` in it does not close the
    // interpolation, and an outer-label line inside it does not end the heredoc.
    if (char === "'" || char === '"' || char === '`') { quote = char; i += 1; continue; }
    if (char === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') i += 1;
      continue;
    }
    if (char === '/' && source[i + 1] === '*') {
      const close = source.indexOf('*/', i + 2);
      i = close === -1 ? source.length : close + 2;
      continue;
    }
    if (char === '#' && source[i + 1] !== '[') {
      while (i < source.length && source[i] !== '\n') i += 1;
      continue;
    }
    if (char === '{') depth += 1;
    else if (char === '}') depth -= 1;
    i += 1;
  }
  // An unterminated heredoc, or an interpolation that never closes, has no
  // known end: keep the rest as it is rather than guess and delete code that
  // may not be a comment.
  return source.length;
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

export function stripComments(code,language='generic'){
  if(typeof code!=='string'||code.length===0)return code;
  const profile=resolveLanguage(language),output=[];
  let mysqlDollars = false;
  const tripleStrings=profile.triple?['"""',"'''"]:[];let i=0;
  while(i<code.length){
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
    const triple=tripleStrings.find(d=>code.startsWith(d,i));
    if(triple){const end=consumeString(code,i,triple);output.push(code.slice(i,end));i=end;continue;}
    if(profile.heredoc&&code.startsWith('<<<',i)){const end=consumeHeredoc(code,i);if(end>i){output.push(code.slice(i,end));i=end;continue;}}
    if(profile.strings.includes(code[i])){const end=consumeString(code,i,code[i]);output.push(code.slice(i,end));i=end;continue;}
    if(profile.dollarQuotes&&!mysqlDollars&&code[i]==='$'){
      const end=consumeDollarQuote(code,i);
      if(end>i){output.push(code.slice(i,end));i=end;continue;}
    }
    if(profile.regex&&code[i]==='/'&&code[i+1]!=='/'&&code[i+1]!=='*'&&looksLikeRegexStart(code,i)){const end=consumeRegex(code,i);output.push(code.slice(i,end));i=end;continue;}
    let matched=false;
    for(const [opening,closing] of profile.block.slice().sort((a,b)=>b[0].length-a[0].length)){
      if(!code.startsWith(opening,i))continue;
      const end=consumeBlockComment(code,i,opening,closing);appendLineBreaks(code,i,end,output);i=end;matched=true;break;
    }
    if(matched)continue;
    const lineMarker=matchesLineMarker(code,i,profile.line);
    if(lineMarker){let end=i+lineMarker.length;while(end<code.length&&!/\r|\n/.test(code[end]))end+=1;i=end;continue;}
    if(profile.keywordLine){const keyword=profile.keywordLine.find(item=>keywordCommentStart(code,i,item));if(keyword){let end=i+keyword.length;while(end<code.length&&!/\r|\n/.test(code[end]))end+=1;i=end;continue;}}
    output.push(code[i]);i+=1;
  }
  return output.join('');
}

export function countRemovedComments(original,stripped){if(original===stripped)return 0;return Math.max(0,original.length-stripped.length);}

const profiles = {
  javascript:{name:'JavaScript',sourceMaps:true,templateLiterals:true,unicodeLineTerminators:true,extensions:['js','jsx','mjs','cjs'],line:['//'],block:[['/*','*/']],strings:['"',"'",'`'],regex:true},
  typescript:{name:'TypeScript',typescriptDirectives:true,sourceMaps:true,templateLiterals:true,unicodeLineTerminators:true,extensions:['ts','tsx','mts','cts'],line:['//'],block:[['/*','*/']],strings:['"',"'",'`'],regex:true},
  java:{name:'Java',javaTextBlocks:true,extensions:['java'],line:['//'],block:[['/*','*/']],strings:['"',"'"]},
  c:{name:'C',extensions:['c','h'],line:['//'],block:[['/*','*/']],strings:['"',"'"]},
  cpp:{name:'C++',cppRaw:true,extensions:['cc','cpp','cxx','hpp','hh','hxx','cu','cuh'],line:['//'],block:[['/*','*/']],strings:['"',"'"]},
  csharp:{name:'C#',csharpStrings:true,extensions:['cs'],line:['//'],block:[['/*','*/']],strings:['"',"'"]},
  go:{name:'Go',goDirectives:true,extensions:['go'],line:['//'],block:[['/*','*/']],strings:['"',"'",'`']},
  rust:{nestedBlock:'/*',name:'Rust',rustLifetimes:true,rustRaw:true,extensions:['rs'],line:['//'],block:[['/*','*/']],strings:['"',"'",'`']},
  swift:{nestedBlock:'/*',name:'Swift',swiftRaw:true,swiftToolsVersion:true,extensions:['swift'],line:['//'],block:[['/*','*/']],strings:['"',"'"]},
  kotlin:{nestedBlock:'/*',name:'Kotlin',extensions:['kt','kts'],line:['//'],block:[['/*','*/']],strings:['"',"'"],rawTriple:true},
  scala:{nestedBlock:'/*',name:'Scala',extensions:['scala','sc'],line:['//'],block:[['/*','*/']],strings:['"',"'"],scalaTriple:true},
  dart:{nestedBlock:'/*',name:'Dart',triple:true,extensions:['dart'],line:['//'],block:[['/*','*/']],strings:['"',"'"]},
  groovy:{name:'Groovy',triple:true,extensions:['groovy','gvy'],line:['//'],block:[['/*','*/']],strings:['"',"'"]},
  php:{name:'PHP',extensions:['php','phtml'],line:['//','#'],block:[['/*','*/']],strings:['"',"'"],regex:true,heredoc:true},
  css:{name:'CSS',sourceMaps:true,extensions:['css'],line:[],block:[['/*','*/']],strings:['"',"'"]},
  scss:{name:'SCSS',cssUrls:true,interpolatedStrings:true,mapKeys:true,extensions:['scss'],line:['//'],block:[['/*','*/']],strings:['"',"'"]},
  less:{name:'Less',cssUrls:true,extensions:['less'],line:['//'],block:[['/*','*/']],strings:['"',"'",'`']},
  html:{name:'HTML',extensions:['html','htm','xhtml'],line:[],block:[['<!--','-->']],strings:['"',"'"]},
  xml:{name:'XML',extensions:['xml','xsd','xsl','svg'],line:[],block:[['<!--','-->']],strings:['"',"'"]},
  markdown:{name:'Markdown',markdownCode:true,extensions:['md','markdown','mdown'],line:[],block:[['<!--','-->']],strings:[]},
  python:{name:'Python',pythonDirectives:true,pythonFStrings:true,extensions:['py','pyw'],line:['#'],block:[],strings:['"',"'"],triple:true},
  starlark:{name:'Starlark',extensions:['bzl','star'],line:['#'],block:[],strings:['"',"'"],triple:true},
  ruby:{name:'Ruby',rubyPercentLiterals:true,extensions:['rb','rake','gemspec'],line:['#'],block:[['=begin','=end']],strings:['"',"'"]},
  perl:{name:'Perl',extensions:['pl','pm'],line:['#'],block:[],strings:['"',"'"],regex:true},
  r:{name:'R',extensions:['r'],line:['#'],block:[],strings:['"',"'",'`']},
  rmarkdown:{name:'R Markdown',rMarkdown:true,extensions:['rmd'],line:[],block:[],strings:[]},
  dotenv:{name:'Dotenv',extensions:['env'],line:['#'],block:[],strings:['"',"'"]},
  ini:{name:'INI',extensions:['ini','cfg'],line:['#',';'],block:[],strings:['"',"'"],wholeLineComments:true},
  systemd:{name:'systemd',extensions:['service','timer','socket','target','mount','path'],line:['#',';'],block:[],strings:['"',"'"],wholeLineComments:true,continuationAwareWholeLineComments:true},
  cmake:{name:'CMake',cmake:true,extensions:['cmake'],line:['#'],block:[],strings:['"']},
  makefile:{name:'Makefile',makefile:true,extensions:['mk'],line:['#'],block:[],strings:[]},
  gitignore:{name:'Git ignore',extensions:['gitignore'],line:['#'],block:[],strings:[],wholeLineComments:true},
  properties:{name:'Java properties',extensions:['properties'],line:['#','!'],block:[],strings:['"'],wholeLineComments:true,continuationAwareWholeLineComments:true},
  graphql:{name:'GraphQL',extensions:['graphql','gql'],line:['#'],block:[],strings:['"'],graphqlBlockStrings:true},
  protobuf:{name:'Protocol Buffers',extensions:['proto'],line:['//'],block:[['/*','*/']],strings:['"',"'"],blockCommentsSeparateTokens:true},
  editorconfig:{name:'EditorConfig',extensions:['editorconfig'],line:['#',';'],block:[],strings:['"',"'"],wholeLineComments:true},
  shell:{name:'Shell',extensions:['sh','bash','zsh','ksh'],line:['#'],block:[],strings:['"',"'"]},
  fish:{name:'Fish',fish:true,extensions:['fish'],line:['#'],block:[],strings:['"',"'"]},
  powershell:{name:'PowerShell',powerShellHereStrings:true,extensions:['ps1','psm1','psd1'],line:['#'],block:[['<#','#>']],strings:['"',"'"]},
  yaml:{name:'YAML',yamlBlockScalars:true,extensions:['yml','yaml'],line:['#'],block:[],strings:['"',"'"]},
  toml:{name:'TOML',tomlStrings:true,extensions:['toml'],line:['#'],block:[],strings:['"',"'"]},
  dockerfile:{name:'Dockerfile',dockerHeredoc:true,extensions:['dockerfile'],line:['#'],block:[],strings:['"',"'"]},
  sql:{name:'SQL',extensions:['sql'],line:['--'],block:[['/*','*/']],strings:['"',"'"],dollarQuotes:true},
  plsql:{name:'PL/SQL',extensions:['pls','pkb','pks'],line:['--'],block:[['/*','*/']],strings:['"',"'"]},
  lua:{name:'Lua',extensions:['lua'],line:['--'],block:[['--[[',']]']],strings:['"',"'"],triple:true},
  haskell:{nestedBlock:'{-',name:'Haskell',haskellPragmas:true,extensions:['hs','lhs'],line:['--'],block:[['{-','-}']],strings:['"',"'"]},
  julia:{nestedBlock:'#=',name:'Julia',extensions:['jl'],line:['#'],block:[['#=','=#']],strings:['"',"'"],triple:true},
  nim:{nestedBlock:'#[',name:'Nim',extensions:['nim'],line:['#'],block:[['#[',']#']],strings:['"',"'"]},
  nix:{name:'Nix',nixStrings:true,nestedBlock:'/*',extensions:['nix'],line:['#'],block:[['/*','*/']],strings:['"']},
  objectivec:{name:'Objective-C',extensions:['mm'],line:['//'],block:[['/*','*/']],strings:['"',"'"],cppRaw:true},
  matlab:{name:'MATLAB',extensions:['m'],line:['%'],block:[['%{','%}']],strings:['"',"'"]},
  fortran:{name:'Fortran',extensions:['f','f90','f95','f03','f08'],line:['!'],block:[],strings:['"',"'"]},
  commonlisp:{name:'Common Lisp',commonLisp:true,nestedBlock:'#|',extensions:['lisp','lsp','cl'],line:[';'],block:[['#|','|#']],strings:['"','|']},
  lisp:{name:'Lisp/Scheme',extensions:['clj','cljs','scm'],line:[';'],block:[],strings:['"']},
  erlang:{name:'Erlang',extensions:['erl','hrl'],line:['%'],block:[],strings:['"',"'"]},
  elixir:{name:'Elixir',elixirSigils:true,extensions:['ex','exs'],line:['#'],block:[],strings:['"',"'"]},
  prolog:{name:'Prolog',extensions:['pro','plg'],line:['%'],block:[['/*','*/']],strings:['"',"'"]},
  pascal:{name:'Pascal',extensions:['pas','pp','inc'],line:['//'],block:[['{','}'],['(*','*)']],strings:['"',"'"]},
  d:{nestedBlock:'/+',name:'D',extensions:['d'],line:['//'],block:[['/*','*/'],['/+','+/']],strings:['"',"'"]},
  solidity:{name:'Solidity',extensions:['sol'],line:['//'],block:[['/*','*/']],strings:['"',"'"]},
  hcl:{name:'HCL/Terraform',hclTemplates:true,extensions:['tf','tfvars','tofu','hcl'],line:['#','//'],block:[['/*','*/']],strings:['"']},
  nginx:{name:'Nginx',extensions:[],line:['#'],block:[],strings:['"',"'"]},
  json:{name:'JSONC',extensions:['jsonc'],line:['//'],block:[['/*','*/']],strings:['"']},
  vb:{name:'Visual Basic',extensions:['vb','vbs','bas'],line:["'"],block:[],strings:['"'],keywordLine:['REM']},
  batch:{name:'Batch',extensions:['bat','cmd'],line:['::'],block:[],strings:['"'],keywordLine:['REM']},
  assembly:{name:'Assembly',extensions:['asm','s'],line:[';','#'],block:[],strings:['"',"'"]},
  cobol:{name:'COBOL',extensions:['cob','cbl'],line:['*>'],block:[],strings:['"',"'"]},
  'cobol-fixed':{name:'COBOL (fixed-format)',extensions:['cob','cbl'],line:['*>'],block:[],strings:['"',"'"],fixedFormat:{indicatorColumn:6,markers:['*','/']}},
  generic:{name:'Generic',extensions:[],line:['//','#','--',';'],block:[['/*','*/'],['<!--','-->']],strings:['"',"'"]}
};
const aliases={gitignore:'gitignore',properties:'properties',graphql:'graphql',gql:'graphql',editorconfig:'editorconfig',ini:'ini',cfg:'ini',cmake:'cmake',mk:'makefile',js:'javascript',jsx:'javascript',mjs:'javascript',cjs:'javascript',ts:'typescript',tsx:'typescript',mts:'typescript',cts:'typescript',html:'html',htm:'html',md:'markdown',markdown:'markdown',mdown:'markdown',rmd:'rmarkdown',rmarkdown:'rmarkdown',xml:'xml',py:'python',rb:'ruby',sh:'shell',bash:'shell',zsh:'shell',fish:'fish',yml:'yaml',yaml:'yaml',ps1:'powershell',sql:'sql',cpp:'cpp',cxx:'cpp',cc:'cpp',hpp:'cpp',cu:'cpp',cuh:'cpp',cs:'csharp',rs:'rust',kt:'kotlin',kts:'kotlin',go:'go',swift:'swift',php:'php',scss:'scss',less:'less',m:'matlab',jl:'julia',nim:'nim',tf:'hcl',tfvars:'hcl',terraform:'hcl',tofu:'hcl',opentofu:'hcl'};
export function getProfiles(){return Object.entries(profiles).map(([id,p])=>({id,name:p.name}));}
export function isKnownLanguage(language){if(typeof language!=='string'||!language.trim())return false;const key=language.trim().toLowerCase();return Object.hasOwn(profiles,key)||Object.hasOwn(aliases,key);}
export function listValidLanguageIds(){return [...new Set([...Object.keys(profiles),...Object.keys(aliases)])].sort();}
export function resolveLanguage(language){if(!language)return profiles.generic;const key=aliases[language.toLowerCase()]||language.toLowerCase();return profiles[key]||profiles.generic;}
export function detectLanguageByFilename(filename='', source=''){
  // Shared extension: keep the MATLAB default without positive Objective-C evidence.
  if (/\.m$/i.test(filename) && /^[ \t]*(?:#\s*import[ \t]+[<"]|@(?:implementation|interface|protocol)\s+[A-Za-z_])/m.test(source)) {
    return 'objectivec';
  }
  const normalized=filename.toLowerCase().replaceAll('\\','/');const basename=normalized.split('/').pop();if(basename==='dockerfile'||basename.startsWith('dockerfile.'))return'dockerfile';if(basename==='makefile'||basename==='gnumakefile')return'makefile';if(basename==='cmakelists.txt')return'cmake';if(basename==='nginx.conf')return'nginx';if(basename.startsWith('.env.'))return'dotenv';const extension=basename.includes('.')?basename.split('.').pop():'';if(aliases[extension])return aliases[extension];const direct=Object.entries(profiles).find(([,p])=>p.extensions.includes(extension));return direct?.[0]||'generic';}
// A manually selected language that disagrees with a recognized filename.
// Null when there is nothing to warn about: no filename (pasted source), no
// explicit selection ('auto'), an unknown extension ('generic'), or a match.
export function languageMismatch(filename, selected, source = '') {
  if (!filename || !selected || selected === 'auto') return null;
  const detected = detectLanguageByFilename(filename, source);
  if (detected === 'generic' || detected === selected) return null;
  return { detected, selected };
}
function mapShebangInterpreter(token){
  const name=token.replaceAll('\\','/').split('/').pop().toLowerCase();
  if(/^python(?:\d+(?:\.\d+)*)?$/.test(name))return'python';
  if(name==='node'||name==='nodejs')return'javascript';
  if(['sh','bash','zsh','dash','ash','ksh','fish'].includes(name))return'shell';
  if(/^ruby(?:\d+(?:\.\d+)*)?$/.test(name))return'ruby';
  if(/^perl(?:\d+(?:\.\d+)*)?$/.test(name))return'perl';
  if(/^php(?:\d+(?:\.\d+)*)?$/.test(name))return'php';
  if(/^lua(?:\d+(?:\.\d+)*)?$/.test(name))return'lua';
  if(name==='rscript')return'r';
  if(name==='pwsh'||name==='powershell')return'powershell';
  if(name==='julia')return'julia';
  if(name==='elixir')return'elixir';
  if(name==='escript')return'erlang';
  return null;
}
export function detectLanguageByShebang(code){
  const match=/^\uFEFF?#![ \t]*(\/[^\r\n]*)/.exec(code);
  if(!match)return null;
  const parts=match[1].trim().split(/\s+/).filter(Boolean);
  if(!parts.length)return null;
  const bin=parts[0].split('/').pop().toLowerCase();
  if(bin!=='env')return mapShebangInterpreter(parts[0]);
  for(let i=1;i<parts.length;i++){
    const part=parts[i];
    if(part==='--'){return i+1<parts.length?mapShebangInterpreter(parts[i+1]):null;}
    if(part==='-S'||part==='--split-string'||part==='-i'||part==='--ignore-environment'||part==='-0'||part==='--null')continue;
    if((part==='-u'||part==='--unset'||part==='-C'||part==='--chdir')&&i+1<parts.length){i++;continue;}
    if(part.startsWith('-'))continue;
    if(/^[A-Za-z_]\w*=/.test(part))continue;
    return mapShebangInterpreter(part);
  }
  return null;
}
export function detectLanguageByContent(code){
  const s=code.slice(0,12000);
  const shebang=detectLanguageByShebang(s);
  if(shebang)return shebang;
  if(/^\s*(?:query|mutation|subscription|fragment)\b[\s\S]*?\{/m.test(s)||/^\s*(?:type|input|interface|enum|union|scalar|schema|directive)\s+[A-Za-z_]\w*\s*\{/m.test(s))return'graphql';
  if(/^\s*(<\?xml|<!DOCTYPE|<html\b)/i.test(s))return'html';
  if(/^\s*(package\s+[\w.]+\s*;|public\s+(?:final\s+)?class\s+)/m.test(s))return'java';
  if(/^\s*#include\s*[<"]/.test(s))return'cpp';
  const esmImport = /^[ \t]*import\s+(?:[$\w]+\s*(?:,\s*)?)?(?:\{[^}]*\}|\*\s+as\s+[$\w]+)?\s+from\s+(['"])[^'"]+\1/m.test(s);
  if(!esmImport && /\b(import\s+[A-Za-z_][\w.]*(?:\s+as\s+\w+)?|def\s+\w+\s*\(|from\s+\w+\s+import\s+)/.test(s))return'python';
  if(/\b(interface|type|enum|namespace)\s+\w+|:\s*(string|number|boolean|unknown|never)\b/.test(s)&&/\b(const|let|function|class)\b/.test(s))return'typescript';
  if(esmImport || /\b(const|let|var|function)\b|=>|console\.log\s*\(/.test(s))return'javascript';
  if(/\b(SELECT|INSERT|UPDATE|DELETE|CREATE\s+TABLE|FROM)\b/i.test(s)&&/\b(FROM|WHERE|VALUES)\b/i.test(s))return'sql';
  return 'generic';
}
export {profiles};

#!/usr/bin/env node
import { readFile, writeFile, readdir, lstat, stat, mkdir, copyFile, chmod, utimes, rename, unlink } from 'node:fs/promises';
import { resolve, join, dirname, relative, basename, extname, sep } from 'node:path';
import { stripComments } from '../src/comment-stripper.js';
import { detectLanguageByFilename } from '../src/languages.js';
const VERSION='2.1.0', EXIT={args:2,read:3,write:4,transform:5};
const HELP='NoCodeComments '+VERSION+'\nUsage: nocodecomments [options] [input]\n  cat file.js | nocodecomments --language javascript\n  nocodecomments app.js --output dist/app.js\n  nocodecomments src --output-dir dist --include "**/*.js" --exclude "**/*.test.js"\nOptions:\n  -l, --language <id>       Explicit language profile\n  -o, --output <file>       Output path for a single file\n      --output-dir <dir>    Recursive destination directory\n      --include <glob>      Repeatable include rule (*, **, ?)\n      --exclude <glob>      Repeatable exclude rule (wins)\n      --config <file>       Version-1 JSON config\n      --ignore-file <name>  Ignore filename (default .nocodecommentsignore)\n      --dry-run             List plan; never write\n      --in-place            Replace one input with backup\n      --backup-suffix <s>   Backup suffix (default .bak)\n  -h, --help                Help\n  -v, --version             Version\nExit codes: 0 success, 2 arguments/config, 3 input, 4 write/partial, 5 transform.\n';
function parse(argv){
 const o={include:[],exclude:[],ignoreFile:'.nocodecommentsignore',backupSuffix:'.bak'},paths=[];
 const values={'-l':'language','--language':'language','-o':'output','--output':'output','--output-dir':'outputDir','--include':'include','--exclude':'exclude','--config':'config','--ignore-file':'ignoreFile','--backup-suffix':'backupSuffix'};
 for(let i=0;i<argv.length;i++){const a=argv[i];if(a==='-h'||a==='--help')o.help=true;else if(a==='-v'||a==='--version')o.version=true;else if(a==='--dry-run')o.dryRun=true;else if(a==='--in-place')o.inPlace=true;else if(values[a]){const v=argv[++i];if(!v||v.startsWith('--'))throw Error('Missing value: '+a);const k=values[a];if(k==='include'||k==='exclude')o[k].push(v);else o[k]=v;}else if(a.startsWith('-'))throw Error('Unknown option: '+a);else paths.push(a);}
 if(paths.length>1)throw Error('Only one input is supported.');o.input=paths[0];
 if(o.inPlace&&(!o.input||o.output||o.outputDir||o.dryRun))throw Error('--in-place requires one file and cannot be combined with output/dry-run.');
 if(o.output&&o.outputDir)throw Error('--output and --output-dir cannot be combined.');
 if(o.input&&o.output&&resolve(o.input)===resolve(o.output))throw Error('Input and output must differ; use --in-place.');
 return o;
}
function glob(pattern){
 const s=pattern.replaceAll('\\','/').replace(/^\.\//,'');let out='^';const special='.+^$(){}|[]\\';
 for(let i=0;i<s.length;i++){const c=s[i];if(c==='*'&&s[i+1]==='*'){i++;if(s[i+1]==='/'){i++;out+='(?:.*/)?';}else out+='.*';}else if(c==='*')out+='[^/]*';else if(c==='?')out+='[^/]';else out+=special.includes(c)?'\\'+c:c;}
 return new RegExp(out+'$');
}
const any=(path,patterns)=>patterns.some(p=>glob(p).test(path));
const language=(path,explicit)=>explicit|| (detectLanguageByFilename(path)!=='generic'?detectLanguageByFilename(path):null);
async function loadConfig(o){
 const path=o.config?resolve(o.config):resolve('.nocodecomments.json');let c={};
 try{c=JSON.parse(await readFile(path,'utf8'));}catch(e){if(e.code!=='ENOENT'||o.config)throw Error('Cannot read config: '+e.message);}
 if(c.version!==undefined&&c.version!==1)throw Error('Config version must be 1.');
 for(const k of Object.keys(c))if(!['version','language','include','exclude','ignoreFile','outputDir'].includes(k))throw Error('Unsupported config key: '+k);
 for(const k of ['include','exclude'])if(c[k]!==undefined&&(!Array.isArray(c[k])||c[k].some(v=>typeof v!=='string')))throw Error(k+' must be an array of strings.');
 return {...o,language:o.language||c.language,include:o.include.length?o.include:(c.include||[]),exclude:o.exclude.length?o.exclude:(c.exclude||[]),ignoreFile:o.ignoreFile!=='.nocodecommentsignore'?o.ignoreFile:(c.ignoreFile||o.ignoreFile),outputDir:o.outputDir||c.outputDir};
}
function rules(text){return text.split(/\r?\n/).map(x=>x.trim()).filter(x=>x&&!x.startsWith('#')).map(x=>({neg:x.startsWith('!'),dir:x.endsWith('/'),p:x.replace(/^!/,'').replace(/\/$/,'').replace(/^\//,'')}));}
function ignored(path,items){let state=false;for(const r of items){const p=r.p.includes('/')?r.p:'**/'+r.p;if(glob(p).test(path)||(r.dir&&path.startsWith(r.p+'/')))state=!r.neg;}return state;}
async function walk(dir,root,parent,o,out){
 let items=parent;try{items=items.concat(rules(await readFile(join(dir,o.ignoreFile),'utf8')));}catch(e){if(e.code!=='ENOENT')throw e;}
 for(const entry of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
  if(entry.name===o.ignoreFile)continue;const path=join(dir,entry.name),st=await lstat(path);if(st.isSymbolicLink())continue;const rel=relative(root,path).split(sep).join('/');
  if(ignored(rel,items))continue;if(st.isDirectory())await walk(path,root,items,o,out);else if(st.isFile()&&language(path,o.language)&&(!o.include.length||any(rel,o.include))&&!any(rel,o.exclude))out.push({path,relative:rel,language:language(path,o.language)});
 }
}
async function selectFiles(input,o){
 const st=await lstat(input);if(st.isSymbolicLink())throw Error('Symbolic-link inputs are skipped.');if(st.isFile()){const lang=language(input,o.language);if(!lang)throw Error('Unknown extension; pass --language.');return [{path:input,relative:basename(input),language:lang}];}
 if(!st.isDirectory())throw Error('Input must be a file or directory.');if(!o.outputDir)throw Error('Directory input requires --output-dir.');const out=[];await walk(input,input,[],o,out);return out;
}
async function writeAtomic(path,data,info){
 await mkdir(dirname(path),{recursive:true});const tmp=path+'.ncc-'+process.pid+'.tmp';
 try{await writeFile(tmp,data);if(info){await chmod(tmp,info.mode);await utimes(tmp,info.atime,info.mtime);}await rename(tmp,path);}catch(e){try{await unlink(tmp);}catch{}throw e;}
}
async function main(){
 let o;try{o=parse(process.argv.slice(2));}catch(e){console.error(e.message+'\nTry --help.');process.exitCode=EXIT.args;return;}
 if(o.help){process.stdout.write(HELP);return;}if(o.version){console.log(VERSION);return;}
 try{o=await loadConfig(o);}catch(e){console.error('Config error: '+e.message);process.exitCode=EXIT.args;return;}
 if(!o.input){if(o.output||o.outputDir||o.inPlace){console.error('stdin writes to stdout only.');process.exitCode=EXIT.args;return;}try{let input='';for await(const part of process.stdin)input+=part;if(o.dryRun)console.error('Would process stdin ('+(o.language||'generic')+')');else process.stdout.write(stripComments(input,o.language||'generic'));}catch(e){console.error(e.message);process.exitCode=EXIT.transform;}return;}
 let selected;try{selected=await selectFiles(resolve(o.input),o);}catch(e){console.error('Input error: '+e.message);process.exitCode=EXIT.read;return;}
 if(!selected.length){console.error('No supported files matched.');return;}let failed=0;
 for(const file of selected){try{
  if(o.dryRun){console.error('Would process '+file.relative+' ('+file.language+')');continue;}
  const info=await stat(file.path),source=await readFile(file.path,'utf8');let result;
  try{result=stripComments(source,file.language);if(typeof result!=='string')throw Error('Transformer returned a non-string value.');}catch(e){console.error('Transform error '+file.relative+': '+e.message);failed++;continue;}
  if(o.inPlace){const backup=file.path+o.backupSuffix;try{await stat(backup);throw Error('Backup already exists: '+backup);}catch(e){if(e.code!=='ENOENT')throw e;}await copyFile(file.path,backup);await writeAtomic(file.path,result,info);}
  else {const dest=o.output?resolve(o.output):o.outputDir?join(resolve(o.outputDir),file.relative):join(dirname(file.path),basename(file.path,extname(file.path))+'.stripped'+extname(file.path));await writeAtomic(dest,result);}
 }catch(e){console.error('File error '+file.relative+': '+e.message);failed++;}}
 if(failed)process.exitCode=EXIT.write;
}
main();

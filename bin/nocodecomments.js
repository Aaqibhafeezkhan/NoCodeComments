#!/usr/bin/env node
import { readFile, writeFile, mkdir, readdir, stat, lstat, chmod, copyFile, rename, unlink, utimes } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { stripComments } from '../src/comment-stripper.js';
import { gitignoreRules, ignoredByGit } from './gitignore.js';
import { detectLanguageByFilename, detectLanguageByShebang, isKnownLanguage, listValidLanguageIds, profiles } from '../src/languages.js';

const VERSION = '2.1.0';
const EXIT = { success: 0, changed: 1, arguments: 2, io: 3, processing: 4 };
const HELP = `NoCodeComments ${VERSION}

Usage:
  nocodecomments [options] [input-file]
  nocodecomments --dir <source-dir> --output-dir <destination-dir> [options]
  nocodecomments --check --dir <source-dir> [options]
  nocodecomments --report --dir <source-dir> [options]
  nocodecomments < input.js

Options:
  -l, --language <name>       Select a language profile
      --filename <name>       Infer a stdin profile without reading the named file
      --list-languages        List profile IDs, names and extensions (use alone)
  -o, --output <file>         Write a file to this path
      --dir <directory>       Process a directory recursively
      --output-dir <directory> Destination for directory processing
      --include <pattern>     Include matching paths (repeatable)
      --exclude <pattern>     Exclude matching paths (repeatable)
      --ignore-file <name>    Ignore file name (default .nocodecommentsignore)
      --respect-gitignore     Apply .gitignore rules within --dir
      --config <file>         Read a versioned JSON config
      --in-place              Replace one input file after creating a .bak backup
      --dry-run               Report planned files without writing output
      --check                 Exit 1 if stripping would change any input (read-only)
      --report                With --dir, list which files are selected and why others are not
      --fail-on-empty         With --check --dir, exit 1 if no supported files are checked
      --preserve-license      Keep SPDX, copyright and other licence comments
      --preserve-toolchain-directives  Keep allowlisted JavaScript/TypeScript toolchain comments
      --json                  Print a JSON summary of the run (see the README)
  -h, --help                  Show this help
  -v, --version               Show the version

Patterns support *, ?, and **. Excludes take precedence over includes.
The default file output is <name>.stripped<extension>. Directory sources are never modified.
`;

function parseArgs(argv) {
  const options = { include: [], exclude: [], ignoreFile: '.nocodecommentsignore' };
  const values = new Map([['--filename','filename'],['-l','language'],['--language','language'],['-o','output'],['--output','output'],['--dir','dir'],['--output-dir','outputDir'],['--include','include'],['--exclude','exclude'],['--ignore-file','ignoreFile'],['--config','config']]);
  for (let i=0;i<argv.length;i+=1) {
    const arg=argv[i];
    if (arg==='--help'||arg==='-h') { options.help=true; continue; }
    if (arg==='--version'||arg==='-v') { options.version=true; continue; }
    if (arg==='--list-languages') {
      if (argv.length!==1) throw new Error('--list-languages must be used alone');
      options.listLanguages=true;
      continue;
    }
    if (arg==='--check') { options.check=true; continue; }
    if (arg==='--fail-on-empty') { options.failOnEmpty=true; continue; }
    if (arg==='--report') { options.report=true; continue; }
    if (arg==='--respect-gitignore') { options.respectGitignore=true; continue; }
    if (arg==='--json') { options.json=true; continue; }
    if (arg==='--preserve-license') { options.preserveLicense=true; continue; }
    if (arg==='--preserve-toolchain-directives') { options.preserveToolchainDirectives=true; continue; }
    if (arg==='--dry-run') { options.dryRun=true; continue; }
    if (arg==='--in-place') { options.inPlace=true; continue; }
    if (values.has(arg)) {
      const key=values.get(arg), value=argv[++i];
      if (!value || value.startsWith('--')) throw new Error(`Missing value for ${arg}`);
      if (key==='include'||key==='exclude') options[key].push(value); else options[key]=value;
      continue;
    }
    if (arg.startsWith('-')) throw new Error(`Unknown option: ${arg}`);
    if (options.input) throw new Error('Only one input file may be supplied');
    options.input=arg;
  }
  if (options.filename && (options.input || options.dir)) throw new Error('--filename is only for stdin');
  if (options.respectGitignore && !options.dir) throw new Error('--respect-gitignore requires --dir');
  if (options.check && (options.dryRun || options.inPlace)) {
    throw new Error('--check cannot be combined with --dry-run or --in-place');
  }
  if (options.report) {
    if (!options.dir) throw new Error('--report requires --dir');
    const conflict=Object.entries({ '--check':options.check, '--dry-run':options.dryRun, '--in-place':options.inPlace, '--json':options.json, '--output':options.output, '--output-dir':options.outputDir, 'an input file':options.input }).find(([,set])=>set);
    if (conflict) throw new Error(`--report cannot be combined with ${conflict[0]}`);
  }
  if (options.failOnEmpty && !(options.check && options.dir)) {
    throw new Error('--fail-on-empty requires --check with --dir');
  }
  return options;
}

function globRegex(pattern) {
  const slash = String.fromCharCode(92);
  const normalized = pattern.replaceAll(slash, '/').replace(/^\.\//, '');
  const specials = '.+^$(){}|[]';
  let source = '^';
  for (let index = 0; index < normalized.length; index += 1) {
    const character = normalized[index];
    if (character === '*' && normalized[index + 1] === '*') {
      index += 1;
      if (normalized[index + 1] === '/') {
        index += 1;
        source += '(?:.*/)?';
      } else {
        source += '.*';
      }
    } else if (character === '*') {
      source += '[^/]*';
    } else if (character === '?') {
      source += '[^/]';
    } else {
      source += specials.includes(character) ? slash + character : character;
    }
  }
  return new RegExp(source + '$');
}

function matchesAny(path, patterns) {
  return patterns.some(pattern=>globRegex(pattern).test(path));
}


async function loadConfig(file) {
  if(!file) {
    const candidate=resolve('.nocodecomments.json');
    try { return JSON.parse(await readFile(candidate,'utf8')); } catch(error) { if(error.code==='ENOENT') return {}; throw new Error(`Invalid .nocodecomments.json: ${error.message}`); }
  }
  return JSON.parse(await readFile(resolve(file),'utf8'));
}

function mergeOptions(cli, config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('Configuration must be a JSON object');
  if(config.version!==undefined&&config.version!==1) throw new Error('Config version must be 1');
  const allowed=['language','include','exclude','ignoreFile','preserveLicense','preserveToolchainDirectives'];
  for(const key of Object.keys(config)) if(!allowed.includes(key)&&key!=='version') throw new Error(`Unknown config key: ${key}`);
  for (const key of ['include','exclude']) {
    if (config[key] !== undefined && (!Array.isArray(config[key]) || config[key].some(value => typeof value !== 'string'))) {
      throw new Error('Config ' + key + ' must be an array of strings');
    }
  }
  if (config.language !== undefined && (typeof config.language !== 'string' || !config.language.trim())) {
    throw new Error('Config language must be a non-empty string');
  }
  if (config.ignoreFile !== undefined && (typeof config.ignoreFile !== 'string' || !config.ignoreFile.trim())) {
    throw new Error('Config ignoreFile must be a non-empty string');
  }
  if (config.preserveLicense !== undefined && typeof config.preserveLicense !== 'boolean') {
    throw new Error('Config preserveLicense must be a boolean');
  }
  if (config.preserveToolchainDirectives !== undefined && typeof config.preserveToolchainDirectives !== 'boolean') {
    throw new Error('Config preserveToolchainDirectives must be a boolean');
  }
  const merged={...config,...cli};
  merged.include=cli.include.length?cli.include:(config.include||[]);
  merged.exclude=cli.exclude.length?cli.exclude:(config.exclude||[]);
  if(cli.ignoreFile==='.nocodecommentsignore'&&config.ignoreFile) merged.ignoreFile=config.ignoreFile;
  for(const key of ['include','exclude']) if(!Array.isArray(merged[key])||merged[key].some(x=>typeof x!=='string')) throw new Error(`Config ${key} must be an array of strings`);
  if (merged.language !== undefined && !isKnownLanguage(merged.language)) {
    throw new Error(`Unknown language "${merged.language}". Valid languages: ${listValidLanguageIds().join(', ')}`);
  }
  return merged;
}

async function walk(root, options) {
  const files=[], symlinks=[];
  async function visit(current, rules, ignoredParent) {
    const entries=await readdir(current,{withFileTypes:true});
    if(options.respectGitignore && !ignoredParent && entries.some(entry=>entry.name==='.gitignore' && entry.isFile())) {
      const file=join(current,'.gitignore');
      rules=rules.concat(gitignoreRules(relativeName(root,file),await readFile(file,'utf8')));
    }
    for(const entry of entries) {
      const full=join(current,entry.name);
      if(entry.isSymbolicLink()) { symlinks.push(full); continue; }
      // Still list skipped paths for --report and --json. A child rule cannot
      // re-include anything under an excluded parent directory.
      const gitIgnore=ignoredParent ?? (rules.length ? ignoredByGit(relativeName(root,full),entry.isDirectory(),rules) : null);
      if(entry.isDirectory()) await visit(full,rules,gitIgnore);
      else if(entry.isFile()) files.push({file:full,gitIgnore});
    }
  }
  await visit(root,[],null);
  return {files,symlinks};
}

async function readIgnoreRules(root, filePath, ignoreName) {
  const rootRelative=relative(root,dirname(filePath));
  const parts=rootRelative?rootRelative.split(sep):[];
  let current=root, rules=[];
  for(const part of [...parts,basename(filePath)]) {
    const ignorePath=join(current,ignoreName);
    try { const text=await readFile(ignorePath,'utf8'); rules.push({base:current,path:ignorePath,text}); } catch(error) { if(error.code!=='ENOENT') throw error; }
    current=join(current,part);
  }
  return rules;
}

// Returns the path of the ignore file that excludes `file`, or null.
function ignoredBy(file, root, rules) {
  const relativePath = relative(root, file).split(sep).join('/');
  let ignored = null;
  for (const rule of rules) {
    const base = relative(root, rule.base).split(sep).join('/');
    const scoped = base ? relativePath.slice(base.length).replace(/^\//, '') : relativePath;
    for (const raw of rule.text.split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#'))) {
      const negate = raw.startsWith('!');
      const pattern = (negate ? raw.slice(1) : raw).replace(/^\//, '');
      const isDirectory = pattern.endsWith('/');
      const candidate = isDirectory ? pattern.slice(0, -1) : pattern;
      const pathPattern = candidate.includes('/') ? candidate : '**/' + candidate;
      const matched = globRegex(pathPattern).test(scoped)
        || (!candidate.includes('/') && globRegex(candidate).test(basename(file)))
        || (isDirectory && (scoped.startsWith(candidate + '/') || scoped.includes('/' + candidate + '/')));
      if (matched) ignored = negate ? null : rule.path;
    }
  }
  return ignored;
}

function outputName(input) {
  const extension=extname(input);
  return join(dirname(input),`${basename(input,extension)}.stripped${extension}`);
}

async function atomicWrite(path, content, mode) {
  await mkdir(dirname(path),{recursive:true});
  const temporary=`${path}.nocodecomments-${process.pid}.tmp`;
  try {
    await writeFile(temporary,content,{encoding:'utf8',mode});
    await chmod(temporary,mode);
    await rename(temporary,path);
  } catch(error) {
    await unlink(temporary).catch(()=>{});
    throw error;
  }
}

function inferLanguage(filename, source) {
  const language = detectLanguageByFilename(filename, source);
  if (language !== 'generic') return language;
  return detectLanguageByShebang(source.slice(0, 12000)) || 'generic';
}

function transformSource(source, language, options = {}) {
  try {
    return stripComments(source, language, {
      preserveLicense: Boolean(options.preserveLicense),
      preserveToolchainDirectives: Boolean(options.preserveToolchainDirectives),
    });
  } catch (cause) {
    const error = new Error('Comment stripping failed', { cause });
    error.code = 'NOCC_PROCESSING';
    throw error;
  }
}

function checkResult(input, source, result, report) {
  if (source===result) return EXIT.success;
  report.note(`Would change: ${input}\n`);
  return EXIT.changed;
}

function errorCode(error) {
  return error.code==='NOCC_PROCESSING'?EXIT.processing:EXIT.io;
}

// Collects what --json prints. Without --json it only passes the notes on to stderr.
function createReport() {
  const lists={ checkedFiles:[], changedFiles:[], skippedFiles:[], errors:[] };
  const names=Object.fromEntries(Object.entries(EXIT).map(([name,code])=>[code,name]));
  return {
    json:false,
    // stdout carries the transformed source, so the summary goes to stderr and the notes are left out there.
    sourceOnStdout:false,
    note(text) { if(!(this.json&&this.sourceOnStdout)) process.stderr.write(text); },
    checked(file, changed) { lists.checkedFiles.push(file); if(changed) lists.changedFiles.push(file); },
    skipped(file) { lists.skippedFiles.push(file); },
    failed(file, code, error) {
      lists.errors.push({ file, type:names[code], message:error.message });
      this.note(`${error.message}\n`);
    },
    print(exitCode) {
      if(!this.json) return;
      const stream=this.sourceOnStdout?process.stderr:process.stdout;
      stream.write(`${JSON.stringify({ version:1, ...lists, exitCode },null,2)}\n`);
    }
  };
}

// Returns why a directory scan passes over a file, or null when it is selected.
async function exclusionReason(file, relativePath, root, language, options, gitIgnore) {
  if(options.include.length&&!matchesAny(relativePath,options.include)) return 'does not match --include';
  const excluded=options.exclude.find(pattern=>matchesAny(relativePath,[pattern]));
  if(excluded!==undefined) return `matches --exclude ${excluded}`;
  if(gitIgnore) return `ignored by ${gitIgnore}`;
  if(!options.respectGitignore || options.ignoreFile!=='.gitignore') {
    const rules=await readIgnoreRules(root,file,options.ignoreFile);
    const ignoreFile=ignoredBy(file,root,rules);
    if(ignoreFile) return `ignored by ${relativeName(root,ignoreFile)}`;
  }
  // Detect dotenv for explicit files without adding secrets to bulk output by default.
  if(!options.language&&language==='dotenv') return 'dotenv files need --language dotenv';
  return language==='generic'?'unsupported file type':null;
}

function relativeName(root, file) {
  return relative(root,file).split(sep).join('/');
}

// Lists each file of a directory once, in path order. It reads ignore files, never the sources.
async function reportSelection(root, options) {
  const {files,symlinks}=await walk(root,options);
  const rows=[];
  for(const {file,gitIgnore} of files) {
    const name=relativeName(root,file);
    const language=options.language||detectLanguageByFilename(file);
    rows.push({ name, language, reason:await exclusionReason(file,name,root,language,options,gitIgnore) });
  }
  for(const link of symlinks) rows.push({ name:relativeName(root,link), reason:'symbolic link' });
  rows.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
  for(const {name,language,reason} of rows) {
    process.stdout.write(reason?`excluded\t${name}\t${reason}\n`:`selected\t${name}\t${language}\n`);
  }
  const selected=rows.filter(row=>!row.reason).length;
  process.stderr.write(`Selected: ${selected}, excluded: ${rows.length-selected}\n`);
  return EXIT.success;
}

async function processFile(input, output, options, report, name) {
  const info=await stat(input);
  const raw=await readFile(input);
  if(raw.includes(0)) throw new Error(`Refusing binary file: ${input}`);
  let source;
  try {
    source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(raw);
  } catch {
    throw new Error(`Invalid UTF-8 in ${input}`);
  }
  const language=options.language||inferLanguage(input,source);
  const result=transformSource(source,language,options);
  if(options.check) {
    report.checked(name,source!==result);
    return checkResult(input,source,result,report);
  }
  if(options.dryRun) {
    report.checked(name,source!==result);
    report.note(`Would process ${input} (${language}) -> ${output}\n`);
    return EXIT.success;
  }
  if(options.inPlace) {
    const backup=`${input}.bak`;
    try { await stat(backup); throw new Error(`Backup already exists: ${backup}`); } catch(error) { if(error.code!=='ENOENT') throw error; }
    await copyFile(input,backup);
    await utimes(backup,info.atime,info.mtime);
    await atomicWrite(input,result,info.mode);
    await chmod(input,info.mode);
    await utimes(input,info.atime,info.mtime);
  } else {
    await atomicWrite(output,result,info.mode);
    await chmod(output,info.mode);
    await utimes(output,info.atime,info.mtime);
  }
  report.checked(name,source!==result);
  return EXIT.success;
}

async function run(report) {
  const argv=process.argv.slice(2);
  let parsed;
  try { parsed=parseArgs(argv); }
  catch(error) {
    report.json=argv.includes('--json');
    report.failed(null,EXIT.arguments,error);
    report.note('Try --help for usage.\n');
    return EXIT.arguments;
  }
  if(parsed.help) { process.stdout.write(HELP); return EXIT.success; }
  if(parsed.version) { process.stdout.write(`${VERSION}\n`); return EXIT.success; }
  if(parsed.listLanguages) {
    for(const id of Object.keys(profiles).sort()) {
      const {name,extensions}=profiles[id];
      const suffixes=extensions.map(ext=>'.'+ext).join(', ')||'-';
      process.stdout.write(`${id}\t${name}\t${suffixes}\n`);
    }
    return EXIT.success;
  }
  report.json=Boolean(parsed.json);
  // Stdin owns stdout only when the command reaches the transformation path.
  report.sourceOnStdout=!parsed.input&&!parsed.dir&&!parsed.output&&!parsed.outputDir&&!parsed.check&&!parsed.dryRun&&!parsed.inPlace;
  let options;
  try { options=mergeOptions(parsed,await loadConfig(parsed.config)); }
  catch(error) {
    report.failed(null,EXIT.arguments,new Error(`Configuration error: ${error.message}`));
    return EXIT.arguments;
  }
  try {
    if(options.inPlace&&(options.dir||options.output||!options.input)) throw new Error('--in-place requires exactly one input file and cannot be combined with --dir or --output');
    if(options.dir) {
      if(options.report) return await reportSelection(resolve(options.dir),options);
      if(!options.check&&!options.outputDir) throw new Error('--output-dir is required with --dir');
      const sourceRoot=resolve(options.dir), destinationRoot=options.outputDir?resolve(options.outputDir):null;
      if (destinationRoot && (destinationRoot === sourceRoot || destinationRoot.startsWith(sourceRoot + sep))) {
        throw new Error('The output directory must be separate from the source directory');
      }
      const {files}=await walk(sourceRoot,options);
      let exitCode=EXIT.success;
      let processed=0, failed=0;
      for(const {file,gitIgnore} of files) {
        const relativePath=relativeName(sourceRoot,file);
        const language=options.language||detectLanguageByFilename(file);
        if(await exclusionReason(file,relativePath,sourceRoot,language,options,gitIgnore)) {
          report.skipped(relativePath);
          continue;
        }
        try {
          const output=destinationRoot?join(destinationRoot,relativePath):null;
          const code=await processFile(file,output,options,report,relativePath);
          exitCode=Math.max(exitCode,code);
          processed+=1;
        } catch(error) {
          failed+=1;
          exitCode=Math.max(exitCode,errorCode(error));
          report.failed(relativePath,errorCode(error),error);
        }
      }
      const skipped=files.length-processed-failed;
      report.note(`Processed: ${processed}, skipped: ${skipped}, failed: ${failed}\n`);
      if (options.failOnEmpty && processed + failed === 0) {
        report.note('No supported files matched the directory/check filters.\n');
        return Math.max(exitCode, EXIT.changed);
      }
      return exitCode;
    }
    if(options.input) {
      const input=resolve(options.input), output=options.output?resolve(options.output):outputName(input);
      if (!options.inPlace && output === input) throw new Error('Output path must differ from the input path; use --in-place to replace the source safely');
      const info=await lstat(input);
      if(!info.isFile()||info.isSymbolicLink()) throw new Error('Input must be a regular file, not a directory or symbolic link');
      return await processFile(input,output,options,report,options.input);
    }
    if(options.output||options.outputDir) throw new Error('An output path requires an input file');
    if(options.dryRun) throw new Error('--dry-run requires a file or directory input');
    let source='';
    for await (const chunk of process.stdin) source+=chunk;
    if(!source) { report.note('No input received on stdin.\n'); return EXIT.success; }
    const language=options.language||inferLanguage(options.filename,source);
    const result=transformSource(source,language,options);
    report.checked(options.filename||'stdin',source!==result);
    if(options.check) return checkResult('stdin',source,result,report);
    process.stdout.write(result);
    return EXIT.success;
  } catch(error) {
    const isArguments=/^(Unknown option:|Missing value for|Only one input|--[a-z-]+ requires|--[a-z-]+ is required|Configuration error:|Output path must differ|The output directory must be separate)/i.test(error.message);
    const code=error.code!=='NOCC_PROCESSING'&&isArguments?EXIT.arguments:errorCode(error);
    const file=options.input||options.dir||options.filename||'stdin';
    report.failed(code===EXIT.arguments?null:file,code,error);
    return code;
  }
}

const report=createReport();
process.exitCode=await run(report);
report.print(process.exitCode);

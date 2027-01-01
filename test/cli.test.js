import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, stat, chmod, readdir, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { getProfiles } from '../src/languages.js';

const cli=join(process.cwd(),'bin/nocodecomments.js');
async function fixture(run) {
  const root=await mkdtemp(join(tmpdir(),'nocodecomments-'));
  try { await run(root); } finally { await import('node:fs/promises').then(fs=>fs.rm(root,{recursive:true,force:true})); }
}
function command(args,cwd,input) {
  return spawnSync(process.execPath,[cli,...args],{cwd,encoding:'utf8',input});
}

test('CLI prints help and version without input',()=> {
  assert.match(command(['--help']).stdout,/Usage:/);
  assert.equal(command(['--version']).stdout.trim(),'2.1.0');
});
test('CLI lists each registered language once in ID order without reading config or stdin',async()=>fixture(async root=>{
  await writeFile(join(root,'.nocodecomments.json'),'invalid config');
  const result=command(['--list-languages'],root);
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.stderr,'');
  assert.equal(command(['--list-languages'],root,'// input\n').stdout,result.stdout);
  const rows=result.stdout.trimEnd().split('\n');
  assert.deepEqual(rows.map(row=>row.split('\t')[0]),getProfiles().map(p=>p.id).sort());
  assert.ok(rows.includes('javascript\tJavaScript\t.js, .jsx, .mjs, .cjs'));
  assert.ok(rows.includes('protobuf\tProtocol Buffers\t.proto'));
  assert.ok(rows.includes('nix\tNix\t.nix'));
  assert.ok(rows.includes('vb\tVisual Basic\t.vb, .vbs, .bas'));
  assert.ok(rows.includes('generic\tGeneric\t-'));
}));

test('CLI strips Protocol Buffers comments by filename or an explicit language',async()=>fixture(async root=>{
  const source='syntax = "proto3";// header\noption (url) = "https://example.test";/* note */\n';
  const expected='syntax = "proto3";\noption (url) = "https://example.test";\n';
  const input=join(root,'schema.proto');
  await writeFile(input,source);

  const fileResult=command([input],root);
  assert.equal(fileResult.status,0,fileResult.stderr);
  assert.equal(await readFile(join(root,'schema.stripped.proto'),'utf8'),expected);
  assert.equal(await readFile(input,'utf8'),source);

  const stdinResult=command(['--language','protobuf'],root,source);
  assert.equal(stdinResult.status,0,stdinResult.stderr);
  assert.equal(stdinResult.stdout,expected);
}));
test('CLI rejects file and processing arguments with --list-languages',()=>{
  for(const args of [['--list-languages','missing.js'],['--language','python','--list-languages']]) {
    const result=command(args);
    assert.equal(result.status,2);
    assert.equal(result.stdout,'');
    assert.match(result.stderr,/--list-languages must be used alone/);
  }
});
test('CLI transforms a file to a separate extension-preserving output',async()=>fixture(async root=>{
  const input=join(root,'sample.js');
  await writeFile(input,'const url=\"https://host//path\"; // remove\n');
  const result=command([input],root);
  assert.equal(result.status,0);
  assert.equal(await readFile(join(root,'sample.stripped.js'),'utf8'),'const url=\"https://host//path\"; \n');
  assert.match(await readFile(input,'utf8'),/remove/);
}));
test('CLI keeps the shebang of a script',async()=>fixture(async root=>{
  const input=join(root,'run.sh');
  await writeFile(input,'\uFEFF#!/usr/bin/env bash\n# note\necho 1 # note\n');
  assert.equal(command([input],root).status,0);
  assert.equal(await readFile(join(root,'run.stripped.sh'),'utf8'),'\uFEFF#!/usr/bin/env bash\n\necho 1 \n');
}));
test('CLI sends stdin output only to stdout',()=>{
  const result=command(['--language','javascript'],tmpdir(),'const x=1; // remove\n');
  assert.equal(result.status,0);
  assert.equal(result.stdout,'const x=1; \n');
  assert.equal(result.stderr,'');
});
test('CLI refuses in-place writes unless an explicit flag creates a backup',async()=>fixture(async root=>{
  const input=join(root,'sample.py');
  await writeFile(input,'value = 1 # remove\n');
  const normal = command([input],root);
  assert.equal(normal.status,0,normal.stderr);
  assert.match(await readFile(input,'utf8'),/# remove/);
  assert.match(await readFile(join(root,'sample.stripped.py'),'utf8'),/value = 1/);
  assert.equal(command(['--in-place',input],root).status,0);
  assert.match(await readFile(input,'utf8'),/value = 1/);
  assert.match(await readFile(input+'.bak','utf8'),/# remove/);
}));
test('--check compares file contents without writing output',async()=>fixture(async root=>{
  const clean='const url = "https://example.com";\n';
  await writeFile(join(root,'a.js'),clean);
  assert.equal(command(['--check','a.js'],root).status,0);
  assert.deepEqual(await readdir(root),['a.js']);

  const dirty=clean+'// remove\n';
  await writeFile(join(root,'a.js'),dirty);
  await writeFile(join(root,'out.js'),'keep');
  const result=command(['--check','a.js','--output','out.js'],root);
  assert.equal(result.status,1,result.stderr);
  assert.equal(result.stdout,'');
  assert.match(result.stderr,/Would change: .*a\.js/);
  assert.equal(await readFile(join(root,'a.js'),'utf8'),dirty);
  assert.equal(await readFile(join(root,'out.js'),'utf8'),'keep');
}));

test('--check reads stdin with the selected language without printing source',()=>{
  for(const [input,status] of [['x = "#"\n',0],['x = 1 # remove\n',1]]) {
    const result=command(['--check','--language','python'],tmpdir(),input);
    assert.equal(result.status,status,result.stderr);
    assert.equal(result.stdout,'');
  }
});

test('--check uses directory filters and gives errors precedence over changes',async()=>fixture(async root=>{
  const src=join(root,'src');
  await mkdir(src);
  await writeFile(join(root,'config.json'),JSON.stringify({version:1,include:['*.js','*.xyz'],ignoreFile:'.skip'}));
  await writeFile(join(src,'.skip'),'ignored.js\n');
  for(const name of ['ignored.js','excluded.js','other.ts']) {
    await writeFile(join(src,name),'// remove\n');
  }
  const args=['--check','--dir','src','--config','config.json','--exclude','excluded.js'];
  await writeFile(join(src,'unsupported.xyz'),'// ignored\n');
  await writeFile(join(src,'clean.js'),'let n = 1;\n');
  assert.equal(command(args,root).status,0);
  await writeFile(join(src,'dirty.js'),'// remove\n');
  const result=command([...args,'--output-dir','out'],root);
  assert.equal(result.status,1,result.stderr);
  assert.equal(result.stdout,'');
  assert.match(result.stderr,/Would change: .*dirty\.js/);
  await assert.rejects(stat(join(root,'out')),{code:'ENOENT'});
  assert.equal(await readFile(join(src,'dirty.js'),'utf8'),'// remove\n');
  await writeFile(join(src,'bad.js'),Buffer.from([0]));
  assert.equal(command(args,root).status,3);
}));

test('--fail-on-empty fails directory checks with no eligible files',async()=>fixture(async root=>{
  const src=join(root,'src');
  await mkdir(src);
  const args=['--check','--dir','src','--fail-on-empty'];
  let result=command(args,root);
  assert.equal(result.status,1,result.stderr);
  assert.match(result.stderr,/no supported files matched/i);
  assert.match(result.stderr,/Processed: 0/);
  await writeFile(join(src,'notes.xyz'),'plain text\n');
  result=command(args,root);
  assert.equal(result.status,1,result.stderr);
  await writeFile(join(src,'a.js'),'let n = 1;\n');
  result=command([...args,'--exclude','a.js'],root);
  assert.equal(result.status,1,result.stderr);
  result=command(args,root);
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stderr,/Processed: 1/);
  // Default behavior is unchanged when the flag is omitted.
  assert.equal(command(['--check','--dir','src','--exclude','a.js'],root).status,0);
}));

test('--fail-on-empty requires --check with --dir',async()=>fixture(async root=>{
  await mkdir(join(root,'src'));
  await writeFile(join(root,'a.js'),'let n = 1;\n');
  for(const args of [
    ['--fail-on-empty','a.js'],
    ['--check','--fail-on-empty','a.js'],
    ['--dir','src','--output-dir','out','--fail-on-empty'],
    ['--fail-on-empty'],
  ]) {
    const result=command(args,root);
    assert.equal(result.status,2,args.join(' '));
    assert.match(result.stderr,/--fail-on-empty requires --check with --dir/);
  }
  assert.match(command(['--help'],root).stdout,/--fail-on-empty/);
}));

test('--check rejects conflicting modes without creating a backup',async()=>fixture(async root=>{
  await writeFile(join(root,'a.js'),'// keep\n');
  for(const flag of ['--in-place','--dry-run']) {
    assert.equal(command(['--check',flag,'a.js'],root).status,2);
  }
  assert.deepEqual(await readdir(root),['a.js']);
  assert.equal(await readFile(join(root,'a.js'),'utf8'),'// keep\n');
}));

test('CLI dry run leaves source and destination untouched',async()=>fixture(async root=>{
  const input=join(root,'sample.js');
  await writeFile(input,'const x=1; // remove\n');
  const result=command(['--dry-run',input],root);
  assert.equal(result.status,0);
  await assert.rejects(stat(join(root,'sample.stripped.js')));
  assert.match(result.stderr,/Would process/);
}));
test('directory processing preserves nested paths and ignores unsupported files',async()=>fixture(async root=>{
  const source=join(root,'source'),dest=join(root,'output');
  await mkdir(join(source,'nested'),{recursive:true});
  await writeFile(join(source,'nested','a.js'),'const a=1; // remove\n');
  await writeFile(join(source,'notes.txt'),'plain text // untouched');
  const result=command(['--dir',source,'--output-dir',dest],root);
  assert.equal(result.status,0,result.stderr);
  assert.equal(await readFile(join(dest,'nested','a.js'),'utf8'),'const a=1; \n');
  await assert.rejects(stat(join(dest,'notes.txt')));
  assert.match(await readFile(join(source,'nested','a.js'),'utf8'),/remove/);
}));
test('dotenv detection works for single files without copying secrets in directory scans',async()=>fixture(async root=>{
  await mkdir(join(root,'src'));
  const input=join(root,'src','.env.local');
  await writeFile(input,'DOCS=https://example.test/#intro # remove\n');
  const args=['--dir','src','--output-dir','out'];
  assert.equal(command(args,root).status,0);
  await assert.rejects(stat(join(root,'out','.env.local')),{code:'ENOENT'});

  const expected='DOCS=https://example.test/#intro \n';
  assert.equal(command([input,'--output','result'],root).status,0);
  assert.equal(await readFile(join(root,'result'),'utf8'),expected);
  assert.equal(command([...args,'--language','dotenv','--include','**/.env*'],root).status,0);
  assert.equal(await readFile(join(root,'out','.env.local'),'utf8'),expected);
}));

test('include, exclude, nested ignore files and negation are applied',async()=>fixture(async root=>{
  const source=join(root,'source'),dest=join(root,'output');
  await mkdir(join(source,'src'),{recursive:true});
  await writeFile(join(source,'.nocodecommentsignore'),'*.generated.js\n');
  await writeFile(join(source,'src','.nocodecommentsignore'),'skip.js\n!keep.js\n');
  for(const name of ['one.js','two.generated.js']) await writeFile(join(source,name),'const x=1; // remove\n');
  for(const name of ['skip.js','keep.js','other.ts']) await writeFile(join(source,'src',name),'const x=1; // remove\n');
  const result=command(['--dir',source,'--output-dir',dest,'--include','**/*.*','--exclude','**/other.ts'],root);
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stderr,/Processed: 2, skipped: 5, failed: 0/);
  await assert.rejects(stat(join(dest,'two.generated.js')));
  await assert.rejects(stat(join(dest,'src','skip.js')));
  assert.ok(await stat(join(dest,'src','keep.js')));
  await assert.rejects(stat(join(dest,'src','other.ts')));
}));
test('configuration defaults are overridden by explicit CLI language',async()=>fixture(async root=>{
  await writeFile(join(root,'.nocodecomments.json'),JSON.stringify({version:1,language:'python',include:['*.py']}));
  const input=join(root,'sample.js');
  await writeFile(input,'const value=1; // keep\n');
  const result=command(['--language','javascript','--output',join(root,'out.js'),input],root);
  assert.equal(result.status,0,result.stderr);
  assert.equal(await readFile(join(root,'out.js'),'utf8'),'const value=1; \n');
}));
test('CLI uses stable argument and I/O exit codes',async()=>fixture(async root=>{
  assert.equal(command(['--not-a-real-option'],root).status,2);
  await mkdir(join(root,'source'));
  assert.equal(command(['--dir',join(root,'source')],root).status,2);
  assert.equal(command([join(root,'missing.js')],root).status,3);
}));

test('CLI refuses source-overlapping destinations and preserves file timestamps',async()=>fixture(async root=>{
  const source=join(root,'source'), input=join(source,'sample.js');
  await mkdir(source,{recursive:true});
  await writeFile(input,'const x=1; // remove\n');
  const earlier=new Date('2020-01-02T03:04:05.000Z');
  const fs=await import('node:fs/promises');
  await fs.utimes(input,earlier,earlier);
  const sameDirectory=command(['--dir',source,'--output-dir',source],root);
  assert.equal(sameDirectory.status,2);
  const output=join(root,'clean.js');
  const result=command(['--output',output,input],root);
  assert.equal(result.status,0,result.stderr);
  const sourceStat=await stat(input), outputStat=await stat(output);
  assert.ok(Math.abs(sourceStat.mtimeMs-outputStat.mtimeMs)<1500);
}));

test('CLI include and exclude options override config defaults',async()=>fixture(async root=>{
  const source=join(root,'source'),dest=join(root,'output');
  await mkdir(source,{recursive:true});
  await writeFile(join(root,'.nocodecomments.json'),JSON.stringify({version:1,include:['*.py'],exclude:['*.js']}));
  await writeFile(join(source,'keep.js'),'const x=1; // remove\n');
  await writeFile(join(source,'skip.py'),'value=1 # remove\n');
  const result=command(['--dir',source,'--output-dir',dest,'--include','*.js','--exclude','*.generated.js'],root);
  assert.equal(result.status,0,result.stderr);
  assert.ok(await stat(join(dest,'keep.js')));
  await assert.rejects(stat(join(dest,'skip.py')));
}));

test('CLI refuses binary files and does not follow symbolic links',async()=>fixture(async root=>{
  const input=join(root,'binary.js');
  await writeFile(input,Buffer.from([0,1,2]));
  assert.equal(command([input],root).status,3);
  const target=join(root,'target.js');
  const link=join(root,'link.js');
  await writeFile(target,'const x=1; // remove\n');
  try {
    await (await import('node:fs/promises')).symlink(target,link);
    assert.equal(command([link],root).status,3);
  } catch (error) {
    if (!['EPERM','EACCES','ENOTSUP','UNKNOWN'].includes(error.code)) throw error;
  }
}));
test('CLI preserves executable permission bits on output',async()=>fixture(async root=>{
  const input=join(root,'run.sh'),output=join(root,'clean.sh');
  await writeFile(input,'echo ok # remove\n');
  await chmod(input,0o755);
  const result=command(['--output',output,input],root);
  assert.equal(result.status,0,result.stderr);
  assert.equal((await stat(output)).mode&0o111,(await stat(input)).mode&0o111);
}));

test('directory summary reports zero counts for an empty tree',async()=>fixture(async root=>{
  await mkdir(join(root,'src'));
  const result=command(['--dir','src','--output-dir','out'],root);
  assert.equal(result.status,0);
  assert.equal(result.stdout,'');
  assert.equal(result.stderr,'Processed: 0, skipped: 0, failed: 0\n');
}));

test('directory summary counts successes, skips and write failures separately',async()=>fixture(async root=>{
  await mkdir(join(root,'src'));
  await mkdir(join(root,'out','broken.js'),{recursive:true});
  for(const name of ['ok.js','broken.js','skip.js','notes.txt']) {
    await writeFile(join(root,'src',name),'// source\n');
  }
  const result=command(['--dir','src','--output-dir','out','--exclude','skip.js'],root);
  assert.equal(result.status,3);
  assert.equal(result.stdout,'');
  assert.match(result.stderr,/broken\.js/);
  assert.match(result.stderr,/Processed: 1, skipped: 2, failed: 1\n$/);
  assert.ok(await stat(join(root,'out','ok.js')));
}));

test('directory dry runs count eligible files without writing them',async()=>fixture(async root=>{
  await mkdir(join(root,'src'));
  await writeFile(join(root,'src','a.js'),'// source\n');
  const result=command(['--dir','src','--output-dir','out','--dry-run'],root);
  assert.equal(result.status,0);
  assert.equal(result.stdout,'');
  assert.match(result.stderr,/Would process/);
  assert.match(result.stderr,/Processed: 1, skipped: 0, failed: 0\n$/);
  await assert.rejects(stat(join(root,'out')));
}));

test('file and directory inputs keep the BOM and reject invalid UTF-8 before writing', async () => fixture(async root => {
  const dir = join(root, 'input');
  const dest = join(root, 'output');
  await mkdir(dir);
  const good = join(dir, 'good.js');
  const bad = join(dir, 'bad.js');
  const copy = join(root, 'copy.js');
  const source = '\uFEFFconst text = "café"; // remove\n';
  const expected = '\uFEFFconst text = "café"; \n';
  await writeFile(good, source);
  await writeFile(bad, Buffer.from([0xc3, 0x28]));

  const file = command([good, '--output', copy], root);
  assert.equal(file.status, 0, file.stderr);
  assert.equal(await readFile(copy, 'utf8'), expected);
  const invalid = command([bad, '--output', copy], root);
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /UTF-8.*bad\.js/);
  assert.equal(await readFile(copy, 'utf8'), expected);

  const batch = command(['--dir', dir, '--output-dir', dest], root);
  assert.notEqual(batch.status, 0);
  assert.match(batch.stderr, /UTF-8.*bad\.js/);
  assert.equal(await readFile(join(dest, 'good.js'), 'utf8'), expected);
  await assert.rejects(stat(join(dest, 'bad.js')), { code: 'ENOENT' });
}));

test('stdin uses env -S without treating JavaScript semicolons as comments',()=>{
  const header='#!/usr/bin/env  -S  node --no-warnings\r\n';
  const input=header+'let x = 3; x++; // note\r\n';
  const result=command([],undefined,input);
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.stdout,header+'let x = 3; x++; \r\n');
});

test('a shebang preserves Python floor division in extensionless files',async()=>fixture(async root=>{
  for(const header of ['#!/usr/bin/env -S python3 -u\n','#!/usr/bin/python3 -u\n']){
    await writeFile(join(root,'run'),header+'print(7 // 2) # note\n');
    const result=command(['run','--output','out'],root);
    assert.equal(result.status,0,result.stderr);
    assert.equal(await readFile(join(root,'out'),'utf8'),header+'print(7 // 2) \n');
  }
}));

test('a known filename or explicit language takes priority over the shebang',()=>{
  const input='#!/usr/bin/env -S node\nprint(7 // 2) # note\n';
  for(const args of [['--filename','example.py'],['--language','python']]){
    const result=command(args,undefined,input);
    assert.equal(result.status,0,result.stderr);
    assert.equal(result.stdout,'#!/usr/bin/env -S node\nprint(7 // 2) \n');
  }
});

test('stdin filename selects a profile without reading a file',async()=>fixture(async root=>{
  const input='name = "demo" # note\n';
  const run=args=>command(args,root,input);
  const hinted=run(['--filename','missing/config.toml']);
  assert.equal(hinted.status,0);
  assert.equal(hinted.stdout,run(['--language','toml']).stdout);
  assert.doesNotMatch(hinted.stdout,/note/);
  assert.equal(run(['--filename','x.unknown']).stdout,run([]).stdout);
  const override=run(['--language','javascript','--filename','x.toml']);
  assert.equal(override.status,0);
  assert.equal(override.stdout,input);
  assert.deepEqual(await readdir(root),[]);
}));

test('stdin filename rejects file and directory inputs and a missing hint',()=>{
  for(const args of [['--filename','x.js','file.js'],['--dir','.','--filename','x.js'],['--filename']]) {
    const result=command(args,undefined,'x');
    assert.notEqual(result.status,0);
    assert.match(result.stderr,/--filename/);
  }
});

test('--json reports an empty directory and keeps the exit code of --fail-on-empty',async()=>fixture(async root=>{
  await mkdir(join(root,'src'));
  const empty=command(['--check','--json','--dir','src'],root);
  assert.equal(empty.status,0);
  assert.deepEqual(JSON.parse(empty.stdout),{ version:1, checkedFiles:[], changedFiles:[], skippedFiles:[], errors:[], exitCode:0 });
  assert.equal(empty.stderr,'Processed: 0, skipped: 0, failed: 0\n');
  const failed=command(['--check','--json','--fail-on-empty','--dir','src'],root);
  assert.equal(failed.status,1);
  assert.equal(JSON.parse(failed.stdout).exitCode,1);
}));

test('--json lists checked, changed, skipped and failed files of a directory',async()=>fixture(async root=>{
  await mkdir(join(root,'src','lib'),{recursive:true});
  await writeFile(join(root,'src','clean.js'),'const a=1;\n');
  await writeFile(join(root,'src','lib','changed.js'),'const b=2; // two\n');
  await writeFile(join(root,'src','excluded.js'),'// out\n');
  await writeFile(join(root,'src','ignored.js'),'// out\n');
  await writeFile(join(root,'src','notes.txt'),'text\n');
  await writeFile(join(root,'src','.nocodecommentsignore'),'ignored.js\n');
  await writeFile(join(root,'src','bad.js'),Buffer.from([97,0]));
  const args=['--dir','src','--exclude','excluded.js'];
  const expected={
    version:1,
    checkedFiles:['clean.js','lib/changed.js'],
    changedFiles:['lib/changed.js'],
    skippedFiles:['.nocodecommentsignore','excluded.js','ignored.js','notes.txt'],
    exitCode:3
  };
  for(const mode of [['--check'],['--dry-run','--output-dir','dry'],['--output-dir','out']]) {
    const result=command([...args,...mode,'--json'],root);
    assert.equal(result.status,3);
    const { errors, ...rest }=JSON.parse(result.stdout);
    for(const key of ['checkedFiles','skippedFiles']) rest[key].sort();
    assert.deepEqual(rest,expected);
    assert.deepEqual(errors.map(({file,type})=>({file,type})),[{file:'bad.js',type:'io'}]);
    assert.match(errors[0].message,/Refusing binary file/);
    assert.match(result.stderr,/Processed: 2, skipped: 4, failed: 1\n$/);
  }
  await assert.rejects(stat(join(root,'dry')));
  assert.equal(await readFile(join(root,'out','lib','changed.js'),'utf8'),'const b=2; \n');
}));

test('--json reports a single file and a missing one',async()=>fixture(async root=>{
  await writeFile(join(root,'a.js'),'let a; // a\n');
  const written=command(['--json','a.js'],root);
  assert.equal(written.status,0);
  assert.deepEqual(JSON.parse(written.stdout),{ version:1, checkedFiles:['a.js'], changedFiles:['a.js'], skippedFiles:[], errors:[], exitCode:0 });
  assert.equal(await readFile(join(root,'a.stripped.js'),'utf8'),'let a; \n');
  const missing=command(['--json','missing.js'],root);
  assert.equal(missing.status,3);
  const summary=JSON.parse(missing.stdout);
  assert.equal(summary.exitCode,3);
  assert.deepEqual([summary.errors[0].file,summary.errors[0].type],['missing.js','io']);
  assert.match(missing.stderr,/ENOENT/);
}));

test('--json leaves stdout to the source when it comes from stdin',()=>{
  const args=['--json','--language','javascript'];
  const result=command(args,undefined,'let a; // a\n');
  assert.equal(result.status,0);
  assert.equal(result.stdout,'let a; \n');
  assert.deepEqual(JSON.parse(result.stderr),{ version:1, checkedFiles:['stdin'], changedFiles:['stdin'], skippedFiles:[], errors:[], exitCode:0 });
  const empty=command(args,undefined,'');
  assert.equal(empty.stdout,'');
  assert.deepEqual(JSON.parse(empty.stderr).checkedFiles,[]);
  const check=command([...args,'--check'],undefined,'let a; // a\n');
  assert.equal(check.status,1);
  assert.deepEqual(JSON.parse(check.stdout).changedFiles,['stdin']);
  assert.equal(check.stderr,'Would change: stdin\n');
});

test('--json reports invalid arguments and config',async()=>fixture(async root=>{
  const cases=[[['--json','--nope'],/Unknown option: --nope/],[['--json','--dir','src'],/--output-dir is required/]];
  for(const [args,message] of cases) {
    const result=command(args,root);
    assert.equal(result.status,2);
    const summary=JSON.parse(result.stdout);
    assert.equal(summary.exitCode,2);
    assert.deepEqual([summary.errors[0].file,summary.errors[0].type],[null,'arguments']);
    assert.match(summary.errors[0].message,message);
    assert.match(result.stderr,message);
  }
  await writeFile(join(root,'.nocodecomments.json'),'{"version":2}');
  const config=command(['--json','--check','--dir','.'],root);
  assert.equal(config.status,2);
  assert.match(JSON.parse(config.stdout).errors[0].message,/^Configuration error:/);
}));

test('--json keeps summaries on stdout when stdin transformation will not run',()=>{
  for (const args of [['--output','result.js'],['--dry-run'],['--in-place']]) {
    const result=command([...args,'--json'],tmpdir(),'const value = 1; // input\n');
    assert.notEqual(result.status,0,args.join(' '));
    const summary=JSON.parse(result.stdout);
    assert.equal(summary.exitCode,result.status,args.join(' '));
    assert.doesNotMatch(result.stderr,/'version'|"version"/,args.join(' '));
  }
});

async function tree(root, files) {
  for (const [name,text] of Object.entries(files)) {
    await mkdir(join(root,name,'..'),{recursive:true});
    await writeFile(join(root,name),text);
  }
}

test('--respect-gitignore scopes nested rules and keeps ignored parents excluded',async()=>fixture(async root=>{
  await tree(root,{
    '.gitignore':'outside.js\n',
    'src/.gitignore':'/root.js\n*.gen.js\n.cache/\n!.cache/keep.js\nlib/**/temp?.js\n',
    'src/root.js':'', 'src/lib/root.js':'', 'src/outside.js':'',
    'src/lib/.gitignore':'!keep.gen.js\n/local.js\n',
    'src/lib/keep.gen.js':'', 'src/keep.gen.js':'', 'src/lib/local.js':'',
    'src/lib/deep/local.js':'', 'src/lib/temp1.js':'', 'src/lib/deep/temp2.js':'',
    'src/lib/deep/nested/temp3.js':'',
    'src/.cache/.gitignore':'!keep.js\n', 'src/.cache/keep.js':'', 'src/.hidden/show.js':'',
    'src/lib/.cache/drop.js':'', 'src/.cache.js':'',
  });
  const args=['--dir','src','--include','**/*.js'];
  const defaults=command([...args,'--report'],root);
  assert.match(defaults.stdout,/selected\troot\.js\tjavascript/);
  const result=command([...args,'--respect-gitignore','--report'],root);
  assert.equal(result.status,0,result.stderr);
  const rows=result.stdout.trimEnd().split('\n').map(line=>line.split('\t'));
  const selected=rows.filter(([state])=>state==='selected').map(([,file])=>file);
  assert.deepEqual(selected,['.cache.js','.hidden/show.js','lib/deep/local.js','lib/keep.gen.js','lib/root.js','outside.js']);
  assert.match(result.stdout,/excluded\tlib\/local\.js\tignored by lib\/\.gitignore\n/);
  assert.match(result.stdout,/excluded\tlib\/temp1\.js\tignored by \.gitignore\n/);
  assert.match(result.stdout,/excluded\tlib\/deep\/temp2\.js\tignored by \.gitignore\n/);
  assert.match(result.stdout,/excluded\tlib\/deep\/nested\/temp3\.js\tignored by \.gitignore\n/);
  assert.match(result.stdout,/excluded\t\.cache\/keep\.js\tignored by \.gitignore\n/);
  const check=command([...args,'--respect-gitignore','--check','--json'],root);
  assert.equal(check.status,0,check.stderr);
  const summary=JSON.parse(check.stdout);
  assert.deepEqual(summary.checkedFiles.sort(),selected);
  assert.ok(summary.skippedFiles.includes('lib/.cache/drop.js'));
}));

test('--respect-gitignore distinguishes a directory from its contents and handles escaped names',async()=>fixture(async root=>{
  await tree(root,{
    'src/.gitignore':'# comment\r\nbuild/**\r\n!build/keep.js\r\nleaf.js/\r\n\\!draft.js\r\n\\#demo.js\r\npart[1-3].js\r\n',
    'src/build/keep.js':'', 'src/build/drop.js':'', 'src/build/sub/keep.js':'',
    'src/leaf.js':'', 'src/lib/leaf.js/child.js':'', 'src/!draft.js':'', 'src/#demo.js':'',
    'src/part2.js':'', 'src/part4.js':'',
  });
  const result=command(['--check','--dir','src','--include','**/*.js','--respect-gitignore','--json'],root);
  assert.equal(result.status,0,result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).checkedFiles.sort(),['build/keep.js','leaf.js','part4.js']);
}));

test('--respect-gitignore keeps explicit filters and the CLI ignore file in force',async()=>fixture(async root=>{
  await tree(root,{
    'src/.gitignore':'*.js\n!keep*.js\n!blocked.js\n!style.css\n',
    'src/.nocodecommentsignore':'blocked.js\n!ignored.js\n',
    'src/keep.js':'let n = 1;// note\n', 'src/keep-out.js':'', 'src/blocked.js':'',
    'src/ignored.js':'\0', 'src/style.css':'',
  });
  const args=['--dir','src','--respect-gitignore','--include','*.js','--exclude','keep-out.js'];
  const report=command([...args,'--report'],root);
  assert.match(report.stdout,/keep-out\.js\tmatches --exclude keep-out\.js/);
  assert.match(report.stdout,/style\.css\tdoes not match --include/);
  assert.match(report.stdout,/blocked\.js\tignored by \.nocodecommentsignore/);
  const result=command([...args,'--output-dir','out'],root);
  assert.equal(result.status,0,result.stderr);
  assert.deepEqual(await readdir(join(root,'out')),['keep.js']);
  assert.equal(await readFile(join(root,'out/keep.js'),'utf8'),'let n = 1;\n');
  assert.equal(command(['--respect-gitignore','src/keep.js'],root).status,2);
}));

test('--report lists selected files and why the others are excluded, without reading or writing them',async()=>fixture(async root=>{
  await tree(root,{
    'src/a b.js':'// note\n', 'src/z.ts':'// note\n', 'src/both.gen.js':'// note\n', 'src/binary.js':'\0', 'src/logo.png':'x', 'src/.env':'KEY=1\n',
    'src/lib/.nocodecommentsignore':'*.js\n!keep.js\n', 'src/lib/drop.js':'// note\n', 'src/lib/keep.js':'// note\n',
    'outside/linked.js':'// note\n',
  });
  await symlink(join(root,'outside'),join(root,'src/link'),'junction');
  const before=await readdir(root,{recursive:true});
  const result=command(['--report','--dir','src','--exclude','**/*.gen.js'],root);
  assert.equal(result.status,0,result.stderr);
  assert.deepEqual(result.stdout.trimEnd().split('\n').map(line=>line.split('\t')),[
    ['excluded','src/.env','dotenv files need --language dotenv'],
    ['selected','src/a b.js','javascript'],
    ['selected','src/binary.js','javascript'],
    ['excluded','src/both.gen.js','matches --exclude **/*.gen.js'],
    ['excluded','src/lib/.nocodecommentsignore','unsupported file type'],
    ['excluded','src/lib/drop.js','ignored by lib/.nocodecommentsignore'],
    ['selected','src/lib/keep.js','javascript'],
    ['excluded','src/link','symbolic link'],
    ['excluded','src/logo.png','unsupported file type'],
    ['selected','src/z.ts','typescript'],
  ].map(([state,name,note])=>[state,name.slice(4),note]));
  assert.equal(result.stderr,'Selected: 4, excluded: 6\n');
  assert.deepEqual(await readdir(root,{recursive:true}),before);
  assert.equal(await readFile(join(root,'src/a b.js'),'utf8'),'// note\n');
}));

test('--report names the filter that decides: include, then exclude, then ignore files',async()=>fixture(async root=>{
  await tree(root,{ '.nocodecommentsignore':'*.js\n', 'a.js':'', 'b.js':'', 'c.css':'' });
  const result=command(['--report','--dir','.','--include','*.js','--exclude','a.js'],root);
  assert.equal(result.stdout,'excluded\t.nocodecommentsignore\tdoes not match --include\nexcluded\ta.js\tmatches --exclude a.js\nexcluded\tb.js\tignored by .nocodecommentsignore\nexcluded\tc.css\tdoes not match --include\n');
}));

test('--report selects the same files as a scan',async()=>fixture(async root=>{
  await tree(root,{ 'src/a.js':'// a\n', 'src/b.txt':'b\n', 'src/sub/c.py':'# c\n', 'src/sub/.nocodecommentsignore':'d.*\n', 'src/sub/d.js':'// d\n' });
  const report=command(['--report','--dir','src'],root).stdout.trimEnd().split('\n').map(line=>line.split('\t'));
  const scan=JSON.parse(command(['--check','--json','--dir','src'],root).stdout);
  assert.deepEqual(report.filter(row=>row[0]==='selected').map(row=>row[1]),scan.checkedFiles.sort());
  assert.deepEqual(report.filter(row=>row[0]==='excluded').map(row=>row[1]),scan.skippedFiles.sort());
}));

test('--report rejects options that process files, and a missing directory',async()=>fixture(async root=>{
  assert.match(command(['--report'],root).stderr,/--report requires --dir/);
  for (const args of [['--check'],['--dry-run'],['--in-place'],['--json'],['--output-dir','out'],['--output','out.js'],['a.js']]) {
    const result=command(['--report','--dir','.',...args],root);
    assert.equal(result.status,2,args.join(' '));
    assert.match(result.stderr,/--report cannot be combined with/);
    assert.doesNotMatch(result.stdout,/selected/);
  }
  const missing=command(['--report','--dir','missing'],root);
  assert.equal(missing.status,3);
  assert.equal(missing.stdout,'');
}));

test('rejects unknown explicit --language and config language before modifying files',async()=>fixture(async root=>{
  const target=join(root,'sample.py');
  const original='x = 1 # keep me\n';
  await writeFile(target,original);

  const cliBad=command(['--language','pythno','--in-place',target],root);
  assert.equal(cliBad.status,2);
  assert.match(cliBad.stderr,/Unknown language "pythno"/);
  assert.match(cliBad.stderr,/Valid languages:/);
  assert.match(cliBad.stderr,/python/);
  assert.equal(await readFile(target,'utf8'),original);

  await writeFile(join(root,'.nocodecomments.json'),'{"language":"pythno"}');
  const cfgBad=command(['--in-place',target],root);
  assert.equal(cfgBad.status,2);
  assert.match(cfgBad.stderr,/Configuration error: Unknown language "pythno"/);
  assert.equal(await readFile(target,'utf8'),original);

  // Explicit generic profile remains valid.
  const explicitGeneric=command(['--language','generic'],root,'const x = 1; // drop\n');
  assert.equal(explicitGeneric.status,0);
  assert.equal(explicitGeneric.stdout,'const x = 1\n');
}));

test('Objective-C and MATLAB share .m, explicit CLI selection wins', async () => fixture(async root => {
  const src = '@implementation Demo\nNSString *s = @"100%"; // remove\n@end\n';
  const expected = src.replace('// remove', '');
  assert.equal(command(['--filename','Demo.m'], root, src).stdout, expected);
  assert.equal(command(['--filename','Demo.m','--language','matlab'], root, src).stdout, src);
  await writeFile(join(root,'Demo.m'), src);
  const result = command(['Demo.m','--output','output.m'], root);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(await readFile(join(root,'output.m'), 'utf8'), expected);
  assert.equal(command(['--filename','calc.m'], root, 'x = 1; % trim').stdout, 'x = 1; ');
}));


test('CLI preserves shell parameter hashes, shebang and executable permission bits', async()=>fixture(async root=>{
  const dollar = String.fromCharCode(36);
  const input=join(root,'run.sh');
  const output=join(root,'run.stripped.sh');
  const source=[
    '#!/usr/bin/env bash',
    'name=release#candidate',
    'short=' + dollar + '{name#release}',
    'long=' + dollar + '{name##release}',
    'printf "%s\\n" "$name" # remove',
    'echo escaped\\#hash',
    '  # full-line comment',
  ].join('\n')+'\n';
  await writeFile(input,source,{mode:0o751});
  await chmod(input,0o751);
  const result=command([input],root);
  assert.equal(result.status,0,result.stderr);
  const expected=source.replace(' # remove','').replace('  # full-line comment','  ');
  assert.equal(await readFile(output,'utf8'),expected);
  assert.equal((await stat(output)).mode&0o777,0o751);
}));

test('CLI preserves allowlisted toolchain comments only when the flag is enabled', async()=>fixture(async root=>{
  const input=join(root,'entry.js');
  const output=join(root,'preserved.js');
  const source=[
    '/*#__PURE__*/ const value = build();',
    '// @vite-ignore',
    'const text = "/*#__PURE__*/";',
    '/* ordinary */',
  ].join('\n')+'\n';
  await writeFile(input,source);
  const defaultResult=command([input],root);
  assert.equal(defaultResult.status,0,defaultResult.stderr);
  const stripped=await readFile(join(root,'entry.stripped.js'),'utf8');
  assert.ok(!stripped.split('\n').some(line=>line.startsWith('/*#__PURE__*/')));
  assert.ok(!stripped.split('\n').includes('// @vite-ignore'));
  assert.doesNotMatch(stripped,/ordinary/);
  assert.ok(stripped.includes('"/*#__PURE__*/"'));
  const optedIn=command(['--preserve-toolchain-directives',input,'--output',output],root);
  assert.equal(optedIn.status,0,optedIn.stderr);
  const preserved=await readFile(output,'utf8');
  assert.ok(preserved.split('\n').some(line=>line.startsWith('/*#__PURE__*/')));
  assert.ok(preserved.split('\n').includes('// @vite-ignore'));
  assert.ok(preserved.includes('"/*#__PURE__*/"'));
  assert.doesNotMatch(preserved,/ordinary/);
}));

test('CLI config accepts the opt-in toolchain preservation boolean', async()=>fixture(async root=>{
  await writeFile(join(root,'.nocodecomments.json'),JSON.stringify({version:1,preserveToolchainDirectives:true}));
  const input=['/*#__PURE__*/ const value = build();','/* ordinary */'].join('\n')+'\n';
  const result=command(['--language','javascript'],root,input);
  assert.equal(result.status,0,result.stderr);
  assert.ok(result.stdout.split('\n').some(line=>line.startsWith('/*#__PURE__*/')));
  assert.doesNotMatch(result.stdout,/ordinary/);
  await writeFile(join(root,'.nocodecomments.json'),JSON.stringify({version:1,preserveToolchainDirectives:'yes'}));
  const invalid=command(['--language','javascript'],root,input);
  assert.equal(invalid.status,2);
  assert.match(invalid.stderr,/preserveToolchainDirectives must be a boolean/);
}));

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, stat, chmod, readdir } from 'node:fs/promises';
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
  assert.ok(rows.includes('vb\tVisual Basic\t.vb, .vbs, .bas'));
  assert.ok(rows.includes('generic\tGeneric\t-'));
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

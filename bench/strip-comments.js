import { performance } from 'node:perf_hooks';
import { stripComments } from '../src/comment-stripper.js';
const target=Number(process.argv[2]||2000000);
const input=('const url="https://example.com/a//b"; // comment\nlet result=value/2; /* comment */\n').repeat(Math.ceil(target/82));
for(const language of ['javascript','python','java','sql']){const start=performance.now();const output=stripComments(input,language);console.log(JSON.stringify({language,inputBytes:Buffer.byteLength(input),outputBytes:Buffer.byteLength(output),elapsedMs:+(performance.now()-start).toFixed(2),heapUsedBytes:process.memoryUsage().heapUsed,node:process.version,platform:process.platform}));}

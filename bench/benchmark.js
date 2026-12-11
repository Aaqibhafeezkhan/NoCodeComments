import { performance } from 'node:perf_hooks';
import { stripComments } from '../src/comment-stripper.js';

const sizes=[100_000,1_000_000,5_000_000];
const samples={javascript:'const url = "https://example.com//path"; // comment\n',python:'url = "https://example.com/#path" # comment\n',java:'String url = "https://example.com//path"; /* comment */\n'};
for(const size of sizes) {
  for(const [language,sample] of Object.entries(samples)) {
    const input=sample.repeat(Math.ceil(size/sample.length)).slice(0,size);
    const before=process.memoryUsage().heapUsed;
    const started=performance.now();
    const output=stripComments(input,language);
    const elapsed=performance.now()-started;
    const memoryDelta=process.memoryUsage().heapUsed-before;
    process.stdout.write(JSON.stringify({language,bytes:input.length,outputBytes:output.length,milliseconds:Number(elapsed.toFixed(2)),heapDeltaBytes:memoryDelta})+'\n');
  }
}

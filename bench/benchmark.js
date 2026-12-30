import { performance } from 'node:perf_hooks';
import { stripComments } from '../src/comment-stripper.js';

const DEFAULT_SIZES = [100_000, 1_000_000, 5_000_000];
const SAMPLES = {
  javascript: 'const url = "https://example.com//path"; // comment\n',
  python: 'url = "https://example.com/#path" # comment\n',
  java: 'String url = "https://example.com//path"; /* comment */\n',
};

function parsePositiveInteger(value, flag, minimum = 1, maximum = 50) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new Error(`${flag} must be an integer from ${minimum} to ${maximum}.`);
  }
  return parsed;
}

function parseArguments(args) {
  const options = { sizes: DEFAULT_SIZES, iterations: 5, warmups: 2 };
  for (let index = 0; index < args.length; index += 1) {
    const flag = args[index];
    if (flag === '--help' || flag === '-h') {
      return { help: true };
    }
    const value = args[index + 1];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${flag}.`);
    if (flag === '--iterations') options.iterations = parsePositiveInteger(value, flag);
    else if (flag === '--warmups') options.warmups = parsePositiveInteger(value, flag, 0, 20);
    else if (flag === '--sizes') {
      const sizes = value.split(',').map(item => parsePositiveInteger(item, flag, 1, 50_000_000));
      options.sizes = [...new Set(sizes)].sort((a, b) => a - b);
    } else {
      throw new Error(`Unknown option: ${flag}`);
    }
    index += 1;
  }
  return options;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function createInput(sample, size) {
  return sample.repeat(Math.ceil(size / sample.length)).slice(0, size);
}

function benchmark(input, language, warmups, iterations) {
  let expectedOutput;
  for (let index = 0; index < warmups; index += 1) {
    expectedOutput = stripComments(input, language);
  }

  const elapsed = [];
  let output = expectedOutput;
  for (let index = 0; index < iterations; index += 1) {
    const started = performance.now();
    output = stripComments(input, language);
    elapsed.push(performance.now() - started);
    if (expectedOutput !== undefined && output !== expectedOutput) {
      throw new Error(`Non-deterministic output for ${language} at ${input.length} bytes.`);
    }
    expectedOutput = output;
  }

  return {
    language,
    inputBytes: input.length,
    outputBytes: output.length,
    iterations,
    medianMilliseconds: Number(median(elapsed).toFixed(2)),
    minMilliseconds: Number(Math.min(...elapsed).toFixed(2)),
    maxMilliseconds: Number(Math.max(...elapsed).toFixed(2)),
  };
}

const options = parseArguments(process.argv.slice(2));
if (options.help) {
  process.stdout.write('Usage: npm run benchmark -- [--sizes 100000,1000000,5000000] [--warmups 2] [--iterations 5]\n');
} else {
  process.stdout.write(JSON.stringify({
    type: 'benchmark',
    node: process.version,
    sizes: options.sizes,
    warmups: options.warmups,
    iterations: options.iterations,
    timing: 'median of repeated runs after warmup',
  }) + '\n');

  for (const size of options.sizes) {
    for (const [language, sample] of Object.entries(SAMPLES)) {
      const input = createInput(sample, size);
      process.stdout.write(JSON.stringify(benchmark(input, language, options.warmups, options.iterations)) + '\n');
    }
  }
}

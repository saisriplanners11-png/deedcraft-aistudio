import { spawn } from 'node:child_process';
import { availableParallelism, totalmem } from 'node:os';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const stages = JSON.parse(await readFile(new URL('./build-stages.json', import.meta.url), 'utf8'));
const requested = process.env.BUILD_QA_WORKERS;
if (requested && !/^[12]$/.test(requested)) throw new Error('BUILD_QA_WORKERS must be 1 or 2.');
const workers = requested ? Number(requested) : Math.min(2, availableParallelism(), totalmem() >= 3 * 1024 ** 3 ? 2 : 1);
const results = [];
const started = performance.now();
let failed = false;

async function run(stage) {
  const start = performance.now();
  console.log(`[build] START ${stage.command}`);
  const [tool, ...args] = stage.command.split(' ');
  const entry = tool === 'vite' ? 'node_modules/vite/bin/vite.js' : tool === 'vitest' ? 'node_modules/vitest/vitest.mjs' : args.shift();
  if (!['node', 'vite', 'vitest'].includes(tool)) throw new Error(`Unsupported build tool: ${tool}`);
  const env = { ...process.env };
  // The runtime was freshly compiled by the preceding mandatory build stage.
  // Reuse it across QA processes instead of bundling it again in every script.
  if (tool === 'node' && entry.startsWith('qa/')) env.NODE_ENV = 'production';
  const code = await new Promise(resolve => {
    const child = spawn(process.execPath, [entry, ...args], { stdio: 'inherit', env });
    child.once('error', error => { console.error(error); resolve(1); });
    child.once('exit', code => resolve(code ?? 1));
  });
  const seconds = (performance.now() - start) / 1000;
  results.push({ command: stage.command, seconds: Number(seconds.toFixed(2)), code });
  console.log(`[build] ${code === 0 ? 'PASS' : 'FAIL'} ${seconds.toFixed(2)}s ${stage.command}`);
  if (code !== 0) failed = true;
}

console.log(`[build] QA concurrency: ${workers}; all regression stages retained.`);
for (let index = 0; index < stages.length && !failed;) {
  if (!stages[index].parallel) { await run(stages[index++]); continue; }
  const group = [];
  while (index < stages.length && stages[index].parallel) group.push(stages[index++]);
  let next = 0;
  await Promise.all(Array.from({ length: workers }, async () => {
    while (!failed && next < group.length) await run(group[next++]);
  }));
}
await mkdir('tmp/build-performance', { recursive: true });
const report = { workers, seconds: Number(((performance.now() - started) / 1000).toFixed(2)), passed: !failed && results.length === stages.length, completed: results.length, expected: stages.length, stages: results };
await writeFile('tmp/build-performance/latest.json', JSON.stringify(report, null, 2) + '\n');
console.log(`[build] ${report.passed ? 'PASS' : 'FAIL'} ${report.seconds}s; ${report.completed}/${report.expected} stages. Timing report: tmp/build-performance/latest.json`);
for (const result of [...results].sort((a, b) => b.seconds - a.seconds).slice(0, 8)) console.log(`[build] slow stage ${result.seconds}s ${result.command}`);
if (!report.passed) process.exitCode = 1;

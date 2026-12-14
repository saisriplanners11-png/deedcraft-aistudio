import { expect, it } from 'vitest';
import { mkdtemp, mkdir, copyFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

it('refreshes a running development runtime when deed rules change', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'deedcraft-runtime-rules-'));
  try {
    await copyFile(new URL('./template-runtime-loader.mjs', import.meta.url), join(directory, 'loader.mjs'));
    await mkdir(join(directory, 'node_modules', 'esbuild'), { recursive: true });
    await writeFile(join(directory, 'node_modules', 'esbuild', 'package.json'), JSON.stringify({ type: 'module', main: 'index.js' }));
    await writeFile(join(directory, 'node_modules', 'esbuild', 'index.js'), `
      import { readFile } from 'node:fs/promises';
      export async function build() {
        return { outputFiles: [{ text: await readFile('./deed-preservation.ts', 'utf8') }] };
      }
    `);
    const result = execFileSync(process.execPath, ['--input-type=module', '-e', `
      import { writeFile } from 'node:fs/promises';
      import { loadTemplateRuntime } from './loader.mjs';
      await writeFile('./deed-preservation.ts', 'export const version = 1;');
      const first = await loadTemplateRuntime();
      const cached = await loadTemplateRuntime();
      await writeFile('./deed-preservation.ts', 'export const version = 2;');
      const second = await loadTemplateRuntime();
      console.log(JSON.stringify([first.version, cached === first, second.version]));
    `], { cwd: directory, env: { ...process.env, NODE_ENV: 'development' }, encoding: 'utf8' });
    expect(JSON.parse(result.trim())).toEqual([1, true, 2]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it('loads the rebuilt validator after a loader reload in the same Node process', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'deedcraft-runtime-cache-'));
  try {
    await copyFile(new URL('./template-runtime-loader.mjs', import.meta.url), join(directory, 'loader.mjs'));
    await mkdir(join(directory, '.runtime'));
    await writeFile(join(directory, '.runtime', 'template-runtime.mjs'), 'export const version = 1;');
    const result = execFileSync(process.execPath, ['--input-type=module', '-e', `
      import { writeFile } from 'node:fs/promises';
      const first = await (await import('./loader.mjs?reload=1')).loadTemplateRuntime();
      await writeFile('./.runtime/template-runtime.mjs', 'export const version = 2;');
      const second = await (await import('./loader.mjs?reload=2')).loadTemplateRuntime();
      console.log(JSON.stringify([first.version, second.version]));
    `], { cwd: directory, env: { ...process.env, NODE_ENV: 'production' }, encoding: 'utf8' });
    expect(JSON.parse(result.trim())).toEqual([1, 2]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

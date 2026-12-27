import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'vite';

// Bundle the reviewer as a single offline file outside Astro's public output.
const result = await build({
  configFile: false,
  publicDir: false,
  build: {
    write: false,
    lib: { entry: 'tools/review.ts', formats: ['iife'], name: 'Review' },
  },
});
const bundle = Array.isArray(result) ? result[0] : result;
const script = bundle.output.find(chunk => chunk.type === 'chunk').code;
const template = await readFile('tools/review.html', 'utf8');
await mkdir('.private', { recursive: true, mode: 0o700 });
await writeFile('.private/review.html', template.replace('/* bundle */', () => script), { mode: 0o600 });
console.log('Open .private/review.html locally to review report files.');

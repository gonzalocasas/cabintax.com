import { execFileSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const contact = process.env.PUBLIC_PRIVACY_CONTACT?.trim();
const controller = process.env.PUBLIC_DATA_CONTROLLER?.trim();
if (contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) throw new Error('Invalid public privacy email.');
if (Boolean(contact) !== Boolean(controller)) throw new Error('Provide both the public contact and controller name.');

execFileSync('node_modules/.bin/astro', ['build'], {
  stdio: 'inherit',
  env: { ...process.env, CABINTAX_RELEASE: 'true' },
});

// Fail on unexpected assets, including documents, source maps or personal files.
const allowed = /^(?:index\.html|404\.html|_headers|robots\.txt|sitemap\.xml|share\.jpg|favicon\.png|(?:report(?:\/(?:withdraw|status))?|policies|rights|check|privacy|methodology|about)\/index\.html|_astro\/[a-zA-Z0-9_.-]+\.(?:js|css|woff2|webp))$/;
const root = 'dist-release';
const paths = await readdir(root, { recursive: true, withFileTypes: true });
for (const entry of paths) {
  if (entry.isDirectory()) continue;
  const path = join(entry.parentPath, entry.name).slice(root.length + 1);
  if (!entry.isFile() || !allowed.test(path)) {
    throw new Error('Unexpected release asset: ' + path);
  }
  if (!/\.(html|json|xml|js|css|txt)$/.test(path)) continue;
  const content = await readFile(join(root, path), 'utf8');
  if (/\.private\/|Photos-1-001|CABINTAX_HANDOFF|IMG_\d{4}|\b\d{13}\b|\bLX\d{4}\b|(?:booking|baggage) (?:code|reference|tag) [A-Z0-9]{6,}/i.test(content)) {
    throw new Error('Possible private information in ' + path);
  }
  if (/\/cases\/|A five-kilo difference/.test(content)) throw new Error('Unapproved case in ' + path);
}
console.log('Release asset checks passed.');
if (!controller) console.log('Privacy contact and controller still required before accepting reports.');

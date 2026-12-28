import { execFileSync } from 'node:child_process';
import { mkdir, writeFile, rename } from 'node:fs/promises';
import { reportSchema, retentionDays } from '../src/content/report.ts';

const args = process.argv.slice(2);
const remote = args.includes('--remote');
const mode = remote ? '--remote' : '--local';
const environment = remote ? ['--env', 'production'] : [];
const cursor = args.find(arg => arg.startsWith('--before='))?.slice(9);
const includePhotos = remote ? args.includes('--photos') : !args.includes('--metadata-only');
const batchSize = includePhotos ? 10 : 250;
if (args.some(arg => !['--local', '--remote', '--photos', '--metadata-only'].includes(arg) && !/^--before=\d+$/.test(arg))
    || (remote && args.includes('--local')) || (args.includes('--photos') && args.includes('--metadata-only'))
    || (cursor && !Number.isSafeInteger(Number(cursor)))) {
  throw new Error('Expected --local or --remote, optional --photos or --metadata-only, and optional --before=<row number>.');
}

function wrangler(command, maxBuffer) {
  return execFileSync('node_modules/.bin/wrangler', [...command, mode, ...environment], {
    encoding: 'utf8', maxBuffer, stdio: ['ignore', 'pipe', 'pipe'],
  });
}

// Only an operator with database access can export reports. Never export withdrawal digests.
function activeRows() {
  const sql = `SELECT rowid AS position, report, photo_key FROM reports
    WHERE report IS NOT NULL AND ready = 1 AND review_status <> 'excluded'
    AND submitted_at > unixepoch() - ${retentionDays * 86400}
    ${cursor ? 'AND rowid < ' + Number(cursor) : ''}
    ORDER BY rowid DESC LIMIT ${batchSize}`;
  const [result] = JSON.parse(wrangler(['d1', 'execute', 'REPORTS', '--json', '--command', sql], 16 * 1024 * 1024));
  if (!result.success) throw new Error('Could not read the inbox.');
  return result.results;
}

function readEvidence(key) {
  if (!/^reports\/[0-9a-f-]{36}$/.test(key)) throw new Error('Unexpected evidence key.');
  const bucket = remote ? 'cabintax-evidence-eu' : 'cabintax-local-evidence';
  const jurisdiction = remote ? ['--jurisdiction', 'eu'] : [];
  return JSON.parse(wrangler(['r2', 'object', 'get', bucket + '/' + key, '--pipe', ...jurisdiction], 2 * 1024 * 1024));
}

const batch = activeRows();
const reports = batch.map(row => {
  const report = JSON.parse(row.report);
  if (!includePhotos) delete report.photos;
  else if (row.photo_key) report.photos = readEvidence(row.photo_key);
  return reportSchema.parse(report);
});
if (includePhotos && batch.some(row => row.photo_key)) {
  // An upload or withdrawal during photo retrieval must not issue a stale export.
  const active = new Set(activeRows().map(row => row.position));
  if (batch.some(row => !active.has(row.position))) throw new Error('The inbox changed. Refresh before review.');
}
await mkdir('.private', { recursive: true, mode: 0o700 });
const destination = '.private/inbox' + (remote ? '' : '-local') + (cursor ? '-' + cursor : '') + '.json';
const temporary = destination + '.tmp';
await writeFile(temporary, JSON.stringify(reports, null, 2), { mode: 0o600 });
await rename(temporary, destination);
console.log(`Exported ${reports.length} reports to ${destination} (${includePhotos ? 'with photos' : 'metadata only'}).`);
if (batch.length === batchSize) console.log('Next page: add --before=' + batch.at(-1).position);

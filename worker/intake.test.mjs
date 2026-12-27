import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from './index.ts';
import { storeReport, withdrawReport, expireReports } from './storage.ts';

function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const migrations = new URL('./migrations/', import.meta.url);
  for (const name of readdirSync(migrations).sort()) db.exec(readFileSync(new URL(name, migrations), 'utf8'));
  const objects = new Map();
  const env = {
    INTAKE_ENABLED: 'true',
    ENVIRONMENT: 'local',
    REPORT_LIMIT: { limit: async () => ({ success: true }) },
    REPORTS: {
      prepare(sql) {
        const query = db.prepare(sql);
        return {
          bind(...values) {
            return {
              first: async column => {
                const row = query.get(...values);
                return column ? row?.[column] ?? null : row ?? null;
              },
              run: async () => ({ meta: query.run(...values) }),
            };
          },
          all: async () => ({ results: query.all() }),
        };
      },
      batch: statements => Promise.all(statements.map(statement => statement.run())),
    },
    EVIDENCE: {
      async put(key, data) { objects.set(key, data); },
      async delete(keys) { for (const key of [keys].flat()) objects.delete(key); },
    },
  };
  return { db, env, objects };
}

function sample() {
  return {
    id: crypto.randomUUID(), version: 1, airline: 'SWISS', month: '2026-01',
    stage: 'Boarding gate', reason: 'Bag size', check: 'Bag sizer',
    outcome: 'Paid', amount: 70, currency: 'EUR', response: 'No complaint yet',
    evidence: [], complaintPermission: true,
  };
}

function request(env, body, origin = 'https://cabintax.com') {
  return worker.fetch(new Request('https://cabintax.com/api/reports', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }), env);
}

test('closed production, missing challenge, cross-origin and unconsented reports fail before storage', async t => {
  const { db, env } = fixture(t);
  const body = { receipt: crypto.randomUUID(), consentVersion: 2, report: sample() };
  assert.equal((await request({ ...env, ENVIRONMENT: 'production' }, body)).status, 503);
  const prod = { ...env, ENVIRONMENT: 'production', TURNSTILE_SITE_KEY: 'test', TURNSTILE_SECRET: 'test' };
  assert.equal((await request(prod, body)).status, 403);
  assert.equal((await request(env, body, 'https://example.org')).status, 403);
  assert.equal((await request(env, { ...body, report: { ...body.report, complaintPermission: false } })).status, 400);
  assert.equal((await request(env, { ...body, report: { ...body.report, photos: ['not-an-image'] } })).status, 400);
  assert.equal(db.prepare('SELECT count(*) AS n FROM reports').get().n, 0);
});

test('a failed photo write stays out of review and a retry uses the same object', async t => {
  const { db, env, objects } = fixture(t);
  const receipt = crypto.randomUUID();
  const report = { ...sample(), photos: ['synthetic-evidence'] };
  const put = env.EVIDENCE.put;
  env.EVIDENCE.put = async () => { throw new Error('Simulated failure'); };
  await assert.rejects(storeReport(env, receipt, report, 2));
  const pending = db.prepare('SELECT * FROM reports').get();
  assert.equal(pending.ready, 0);
  assert.ok(!pending.report.includes('synthetic-evidence'));
  env.EVIDENCE.put = put;
  assert.equal(await storeReport(env, receipt, report, 2), 'retry');
  assert.equal(db.prepare('SELECT ready FROM reports').get().ready, 1);
  assert.equal(objects.size, 1);
  assert.ok(objects.has(pending.photo_key));
  assert.equal(await storeReport(env, receipt, { ...report, amount: 71 }, 2), 'conflict');
  assert.equal(await withdrawReport(env, receipt), true);
  assert.equal(await storeReport(env, receipt, report, 2), 'conflict');
  assert.equal(objects.size, 0);
});

test('withdrawal during a photo write cannot restore the report or leave the image behind', async t => {
  const { db, env, objects } = fixture(t);
  const receipt = crypto.randomUUID();
  const put = env.EVIDENCE.put;
  env.EVIDENCE.put = async (key, data) => {
    await withdrawReport(env, receipt);
    await put(key, data);
  };
  assert.equal(await storeReport(env, receipt, { ...sample(), photos: ['synthetic'] }, 2), 'conflict');
  assert.equal(db.prepare('SELECT report FROM reports').get().report, null);
  assert.equal(objects.size, 0);
});

test('the cleanup job retries failed deletions and expires old reports', async t => {
  const { db, env, objects } = fixture(t);
  const receipt = crypto.randomUUID();
  await storeReport(env, receipt, { ...sample(), photos: ['synthetic'] }, 2);
  await storeReport(env, crypto.randomUUID(), sample(), 2);
  const remove = env.EVIDENCE.delete;
  env.EVIDENCE.delete = async () => { throw new Error('Simulated failure'); };
  await assert.rejects(withdrawReport(env, receipt));
  assert.equal(db.prepare('SELECT count(*) AS n FROM reports WHERE report IS NOT NULL').get().n, 1);
  env.EVIDENCE.delete = remove;
  db.exec('UPDATE reports SET submitted_at = 0 WHERE report IS NOT NULL');
  await expireReports(env);
  assert.equal(objects.size, 0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM reports').get().n, 1);
  assert.equal(db.prepare('SELECT photo_key FROM reports').get().photo_key, null);
});

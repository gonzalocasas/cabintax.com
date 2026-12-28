import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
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
              all: async () => ({ results: query.all(...values) }),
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

function request(env, body, origin = 'https://cabintax.com', path = '', ctx) {
  return worker.fetch(new Request('https://cabintax.com/api/reports' + path, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }), env, ctx);
}

test('only a newly saved report triggers a private owner alert, even on concurrent retries', async t => {
  const { env } = fixture(t);
  const messages = [];
  const jobs = [];
  const ctx = { waitUntil: job => jobs.push(job) };
  env.ADMIN_EMAIL = 'owner@example.test';
  env.OWNER_ALERTS = { send: async message => messages.push(message) };
  const body = { receipt: crypto.randomUUID(), consentVersion: 2, report: sample() };
  const submit = payload => request(env, payload, undefined, '', ctx);
  assert.equal((await submit({ ...body, report: { ...body.report, complaintPermission: false } })).status, 400);
  const results = await Promise.all([submit(body), submit(body)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 201]);
  await Promise.all(jobs);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].to, env.ADMIN_EMAIL);
  assert.match(messages[0].text, /https:\/\/cabintax.com\/admin/);
  for (const value of [body.receipt, body.report.id, body.report.airline, body.report.currency]) {
    assert.ok(!JSON.stringify(messages[0]).includes(value));
  }
  env.OWNER_ALERTS.send = async () => { throw new Error('Delivery unavailable'); };
  t.mock.method(console, 'error', () => {});
  const next = { ...body, receipt: crypto.randomUUID(), report: sample() };
  assert.equal((await submit(next)).status, 201);
  await Promise.all(jobs);
  assert.equal((await submit(next)).status, 200);
  assert.equal(jobs.length, 2);
});

test('simultaneous photo uploads complete once and preserve the evidence', async t => {
  const { env, objects } = fixture(t);
  const receipt = crypto.randomUUID();
  const report = { ...sample(), photos: ['synthetic'] };
  const results = await Promise.all([storeReport(env, receipt, report, 2), storeReport(env, receipt, report, 2)]);
  assert.deepEqual(results.sort(), ['created', 'retry']);
  assert.equal(objects.size, 1);
});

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

test('dashboard requires a signed owner identity and hides withdrawn submissions', async t => {
  const { env } = fixture(t);
  const issuer = 'https://test-office.cloudflareaccess.com';
  const owner = 'owner@example.test';
  Object.assign(env, { ACCESS_ISSUER: issuer, ACCESS_AUD: 'test-inbox', ADMIN_EMAIL: owner });
  const { publicKey, privateKey } = await generateKeyPair('RS256', { extractable: true });
  const key = await exportJWK(publicKey);
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(String(url), issuer + '/cdn-cgi/access/certs');
    return Response.json({ keys: [{ ...key, kid: 'test' }] });
  });
  const signed = (email, aud = 'test-inbox') => new SignJWT({ email })
    .setProtectedHeader({ alg: 'RS256', kid: 'test' })
    .setIssuer(issuer).setAudience(aud).setIssuedAt().setExpirationTime('5m').sign(privateKey);
  const admin = (token, path = '', init = {}) => worker.fetch(new Request('https://cabintax.com/admin' + path, {
    ...init, headers: { ...init.headers, 'Cf-Access-Jwt-Assertion': token },
  }), env);
  const receipt = crypto.randomUUID();
  const report = sample();
  await storeReport(env, receipt, report, 2);
  for (const token of ['', 'invalid', await signed('other@example.test'), await signed(owner, 'other-app')]) {
    assert.equal((await admin(token)).status, 403);
    assert.equal((await admin(token, '?view=mail')).status, 403);
  }
  const token = await signed(owner);
  const page = await admin(token);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('Cache-Control'), /no-store/);
  assert.equal(page.headers.get('Referrer-Policy'), 'same-origin');
  const html = await page.text();
  assert.match(html, /SWISS/);
  assert.ok(!html.includes(receipt));
  const edit = { method: 'POST', headers: { Origin: 'https://cabintax.com' },
    body: new URLSearchParams({ kind: 'report', id: '1-' + report.id, previous: 'new', next: 'reviewed' }) };
  assert.equal((await admin(token, '', { ...edit, headers: { Origin: 'https://example.test' } })).status, 403);
  assert.equal((await admin(token, '', { ...edit, headers: { Origin: 'null' } })).status, 403);
  assert.equal((await admin(token, '', edit)).status, 303);
  assert.match(await (await admin(token, '?status=reviewed')).text(), /70.00 EUR/);
  const change = (kind, previous, next) => admin(token, '?status=reviewed&airline=SWISS', {
    ...edit, body: new URLSearchParams({ kind, id: '1-' + report.id, previous, next }),
  });
  const filed = await change('complaint', '', 'filed');
  assert.equal(filed.status, 303);
  assert.equal(filed.headers.get('Location'), '/admin?status=reviewed&airline=SWISS');
  assert.equal((await change('complaint', '', 'draft')).status, 409);
  assert.equal((await change('details', '', 'fare')).status, 303);
  const lookup = () => request(env, { receipt }, undefined, '/status');
  const status = await lookup();
  assert.match(status.headers.get('Cache-Control'), /no-store/);
  assert.deepEqual(await status.json(), {
    code: 'status', review: 'reviewed', complaint: 'filed', question: 'fare',
    reference: 'CT-' + report.id.slice(0, 13), subscribed: 0,
  });
  assert.equal((await change('details', 'fare', '')).status, 303);
  assert.equal((await (await lookup()).json()).question, null);
  await withdrawReport(env, receipt);
  assert.equal((await lookup()).status, 404);
  assert.doesNotMatch(await (await admin(token)).text(), /70.00 EUR/);
  assert.equal((await admin(token, '?photos=1-' + report.id)).status, 404);
});

test('email requires a separate opt-in and stays outside the report and status response', async t => {
  const { env, db } = fixture(t);
  const body = { receipt: crypto.randomUUID(), consentVersion: 2, report: sample(),
    followUp: { email: 'passenger@example.test', permission: true } };
  assert.equal((await request(env, body)).status, 409);
  env.NOTIFICATIONS = { send: async () => { throw new Error('No mail on submission'); } };
  env.NOTIFICATION_FROM = 'privacy@example.test';
  assert.equal((await request(env, { ...body, followUp: { email: body.followUp.email } })).status, 400);
  assert.equal((await request(env, body)).status, 201);
  assert.equal((await request(env, body)).status, 200);
  const row = db.prepare('SELECT report, contact_email FROM reports').get();
  assert.equal(row.contact_email, body.followUp.email);
  assert.ok(!row.report.includes(body.followUp.email));
  const lookup = () => request(env, { receipt: body.receipt }, undefined, '/status');
  const result = await (await lookup()).json();
  assert.equal(result.subscribed, 1);
  assert.ok(!JSON.stringify(result).includes(body.followUp.email));
  assert.equal((await request(env, { receipt: body.receipt }, undefined, '/unsubscribe')).status, 200);
  assert.equal((await (await lookup()).json()).subscribed, 0);
  assert.equal(db.prepare('SELECT contact_email FROM reports').get().contact_email, null);
});

test('privacy mail is forwarded independently of report intake and retries preserve the operator status', async t => {
  const { db, env } = fixture(t);
  env.INTAKE_ENABLED = 'false';
  env.PRIVACY_FORWARD_TO = 'office@example.test';
  const forwarded = [];
  const message = {
    to: 'privacy@cabintax.com',
    from: 'sender@example.test',
    headers: new Headers({ 'message-id': '<test@example.test>', subject: 'Privacy request' }),
    forward: async to => forwarded.push(to),
  };
  await worker.email(message, env);
  db.prepare("UPDATE privacy_mail SET status = 'resolved'").run();
  await worker.email(message, env);
  assert.deepEqual(forwarded, ['office@example.test', 'office@example.test']);
  assert.deepEqual(db.prepare('SELECT status FROM privacy_mail').all().map(row => row.status), ['resolved']);
  assert.equal(db.prepare('SELECT count(*) AS n FROM reports').get().n, 0);
  db.prepare('UPDATE privacy_mail SET received_at = unixepoch() - 180 * 86400').run();
  await worker.email({ ...message, headers: new Headers({ subject: 'New message' }) }, env);
  await worker.scheduled({}, env);
  assert.deepEqual(db.prepare('SELECT subject FROM privacy_mail').all().map(row => row.subject), ['New message']);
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

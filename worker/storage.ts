import type { D1Database, R2Bucket } from '@cloudflare/workers-types';
import { retentionDays, type Report } from '../src/content/report.ts';

export interface Storage {
  REPORTS: D1Database;
  EVIDENCE: R2Bucket;
}

export const activeReport = 'report IS NOT NULL AND ready = 1 AND submitted_at > unixepoch() - ' + retentionDays * 86400;

export async function digest(value: string) {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function storeReport(env: Storage, receipt: string, report: Report, consentVersion: number, email?: string) {
  const key = await digest(receipt.toLowerCase());
  const { photos, ...record } = report;
  const payload = JSON.stringify(record);
  const hash = await digest(JSON.stringify(email ? { report, email } : report));
  let photoKey = photos?.length ? 'reports/' + crypto.randomUUID() : null;

  // Reserve the receipt first. A retry uses the same object key, and incomplete
  // uploads stay out of the reviewer until the photos are durably stored.
  const inserted = await env.REPORTS.prepare(
    'INSERT INTO reports (receipt_digest, consent_version, report, payload_digest, photo_key, ready, contact_email) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING'
  ).bind(key, consentVersion, payload, hash, photoKey, photoKey ? 0 : 1, email ?? null).run();
  if (!inserted.meta.changes) {
    const row = await env.REPORTS.prepare(
      'SELECT report, payload_digest, photo_key, ready FROM reports WHERE receipt_digest = ?'
    ).bind(key).first<{ report: string | null; payload_digest: string | null; photo_key: string | null; ready: number }>();
    // Earlier local records stored the full payload inline.
    if (!row?.report || (row.payload_digest ? row.payload_digest !== hash : email || row.report !== JSON.stringify(report))) {
      return 'conflict';
    }
    if (row.ready) return 'retry';
    photoKey = row.photo_key;
  }

  if (photoKey && photos) {
    await env.EVIDENCE.put(photoKey, JSON.stringify(photos), {
      httpMetadata: { contentType: 'application/json', cacheControl: 'private, no-store' },
    });
    // Only the first completed upload becomes a new report. A concurrent retry
    // must preserve the shared object and must not trigger a second alert.
    const completed = await env.REPORTS.prepare(
      'UPDATE reports SET ready = 1 WHERE receipt_digest = ? AND photo_key = ? AND report IS NOT NULL AND ready = 0'
    ).bind(key, photoKey).run();
    if (!completed.meta.changes) {
      const ready = await env.REPORTS.prepare(
        'SELECT ready FROM reports WHERE receipt_digest = ? AND photo_key = ? AND report IS NOT NULL'
      ).bind(key, photoKey).first<number>('ready');
      if (ready) return 'retry';
      // A withdrawal or expiry won the race with the object write.
      await env.EVIDENCE.delete(photoKey);
      return 'conflict';
    }
  }
  return inserted.meta.changes ? 'created' : 'retry';
}

async function removeEvidence(env: Storage, photoKey: string) {
  await env.EVIDENCE.delete(photoKey);
  await env.REPORTS.prepare('UPDATE reports SET photo_key = NULL WHERE photo_key = ? AND report IS NULL')
    .bind(photoKey).run();
}

const clearReport = 'UPDATE reports SET report = NULL, payload_digest = NULL, contact_email = NULL, ' +
  'complaint_stage = NULL, details_needed = NULL, notification_state = NULL';

export async function withdrawReport(env: Storage, receipt: string) {
  const key = await digest(receipt.toLowerCase());
  const row = await env.REPORTS.prepare(
    clearReport + ' WHERE receipt_digest = ? RETURNING photo_key'
  ).bind(key).first<{ photo_key: string | null }>();
  if (!row) return false;
  // Preserve a retryable cleanup reference if R2 is temporarily unavailable.
  if (row.photo_key) await removeEvidence(env, row.photo_key);
  return true;
}

export async function expireReports(env: Storage) {
  const cutoff = Math.floor(Date.now() / 1000) - retentionDays * 86400;
  const incomplete = Math.floor(Date.now() / 1000) - 86400;
  await env.REPORTS.prepare(
    clearReport + ' WHERE report IS NOT NULL ' +
    'AND (submitted_at <= ? OR (ready = 0 AND submitted_at <= ?))'
  ).bind(cutoff, incomplete).run();
  const { results } = await env.REPORTS.prepare(
    'SELECT photo_key FROM reports WHERE report IS NULL AND photo_key IS NOT NULL ORDER BY submitted_at LIMIT 500'
  ).all<{ photo_key: string }>();
  for (let i = 0; i < results.length; i += 50) {
    const keys = results.slice(i, i + 50).map(row => row.photo_key);
    await env.EVIDENCE.delete(keys);
    await env.REPORTS.batch(keys.map(key => env.REPORTS.prepare(
      'UPDATE reports SET photo_key = NULL WHERE photo_key = ? AND report IS NULL'
    ).bind(key)));
  }
  await env.REPORTS.prepare('DELETE FROM reports WHERE submitted_at <= ? AND report IS NULL AND photo_key IS NULL')
    .bind(cutoff).run();
}

import type { ExecutionContext, RateLimit, SendEmail } from '@cloudflare/workers-types';
import { submissionSchema, withdrawalSchema } from '../src/content/report.ts';
import { maxPhotos, maxPhotoChars } from '../src/content/images.ts';
import { activeReport, digest, storeReport, withdrawReport, expireReports, type Storage } from './storage.ts';
import { expireMail, handleMail } from './mail.ts';
import { admin, type AdminEnv } from './admin.ts';

interface Env extends Storage, AdminEnv {
  ASSETS: { fetch: typeof fetch };
  REPORT_LIMIT: RateLimit;
  INTAKE_ENABLED: string;
  ENVIRONMENT: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET?: string;
  PRIVACY_FORWARD_TO?: string;
  OWNER_ALERTS?: SendEmail;
}

function enabled(env: Env) {
  return env.INTAKE_ENABLED === 'true' &&
    (env.ENVIRONMENT === 'local' || (env.ENVIRONMENT === 'production' && !!env.TURNSTILE_SITE_KEY && !!env.TURNSTILE_SECRET));
}

function notificationsEnabled(env: Env) {
  return !!env.NOTIFICATIONS && !!env.NOTIFICATION_FROM;
}

const reportBytes = 4096;

function reply(status: number, code: string) {
  return Response.json({ code }, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function readBody(request: Request, maxBytes: number) {
  if (!request.body || Number(request.headers.get('Content-Length')) > maxBytes) return;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let used = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (used + value.length > maxBytes) {
      await reader.cancel();
      return;
    }
    chunks.push(value);
    used += value.length;
  }
  try {
    const buffer = new Uint8Array(used);
    let offset = 0;
    for (const chunk of chunks) {
      buffer.set(chunk, offset);
      offset += chunk.length;
    }
    const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer));
    if (used > reportBytes && !body?.report?.photos?.length) return;
    return body;
  } catch {
    return;
  }
}

async function verifyChallenge(env: Env, token: string | undefined, hostname: string) {
  if (env.ENVIRONMENT === 'local') return true;
  if (!token || !env.TURNSTILE_SECRET || hostname !== 'cabintax.com') return false;
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token }),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error('Challenge service unavailable');
  const result = await response.json() as { success: boolean; hostname?: string; action?: string };
  return result.success && result.hostname === hostname && result.action === 'report';
}

async function notifyOwner(env: Env) {
  if (!env.OWNER_ALERTS || !env.ADMIN_EMAIL) return;
  try {
    await env.OWNER_ALERTS.send({
      from: 'alerts@cabintax.com',
      to: env.ADMIN_EMAIL,
      subject: 'Cabin Tax · New passenger report',
      text: 'A new passenger report is ready for review.\n\nOpen the dashboard: https://cabintax.com/admin?status=new',
    });
  } catch {
    // A delivery failure must never cause a passenger to retry a saved report.
    console.error('Could not send the new report alert.');
  }
}

async function submit(env: Env, body: unknown, hostname: string, ctx: ExecutionContext) {
  const result = submissionSchema.safeParse(body);
  if (!result.success) return reply(400, 'invalid');
  const { receipt, report, consentVersion, challenge, followUp } = result.data;
  if (followUp && !notificationsEnabled(env)) return reply(409, 'notifications-unavailable');
  if (!await verifyChallenge(env, challenge, hostname)) return reply(403, 'challenge');
  const status = await storeReport(env, receipt, report, consentVersion, followUp?.email);
  if (status === 'conflict') return reply(409, 'conflict');
  if (status === 'created' && env.OWNER_ALERTS) ctx.waitUntil(notifyOwner(env));
  return reply(status === 'created' ? 201 : 200, 'received');
}

async function manageReport(env: Env, body: unknown, action: string) {
  const result = withdrawalSchema.safeParse(body);
  if (!result.success) return reply(400, 'invalid');
  const { receipt } = result.data;
  if (action === 'withdraw') {
    return await withdrawReport(env, receipt) ? reply(200, 'withdrawn') : reply(404, 'unknown');
  }
  const key = await digest(receipt.toLowerCase());
  const where = ' WHERE receipt_digest = ? AND ' + activeReport;
  if (action === 'unsubscribe') {
    const removed = await env.REPORTS.prepare('UPDATE reports SET contact_email = NULL' + where).bind(key).run();
    return removed.meta.changes ? reply(200, 'unsubscribed') : reply(404, 'unknown');
  }
  const status = await env.REPORTS.prepare(
    'SELECT review_status AS review, complaint_stage AS complaint, details_needed AS question, ' +
    "contact_email IS NOT NULL AS subscribed, CASE WHEN details_needed IS NOT NULL THEN 'CT-' || substr(json_extract(report, '$.id'), 1, 13) END AS reference FROM reports" + where
  ).bind(key).first();
  if (!status) return reply(404, 'unknown');
  return Response.json({ code: 'status', ...status }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export default {
  email: handleMail,

  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/admin' || url.pathname === '/admin/') return admin(request, env);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    const intake = url.pathname === '/api/reports';
    const action = url.pathname.slice('/api/reports/'.length);
    if (!intake && !['/api/reports/withdraw', '/api/reports/status', '/api/reports/unsubscribe'].includes(url.pathname)) return reply(404, 'unknown');
    if (intake && request.method === 'GET') {
      if (!enabled(env)) return reply(200, 'closed');
      return Response.json({
        code: 'open', notifications: notificationsEnabled(env), siteKey: env.ENVIRONMENT === 'production' ? env.TURNSTILE_SITE_KEY : undefined,
      }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (request.method !== 'POST') return reply(405, 'method');
    if (request.headers.get('Origin') !== url.origin) return reply(403, 'origin');
    if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return reply(415, 'format');
    if (intake && !enabled(env)) return reply(503, 'closed');
    try {
      // The address is used only for the edge rate limit. It is never written to D1.
      const address = request.headers.get('CF-Connecting-IP') || 'local';
      const key = (intake ? 'submit:' : 'manage:') + address;
      if (!(await env.REPORT_LIMIT.limit({ key })).success) return reply(429, 'limited');
      const body = await readBody(request, intake ? reportBytes + maxPhotos * maxPhotoChars : 256);
      return intake ? await submit(env, body, url.hostname, ctx) : await manageReport(env, body, action);
    } catch {
      return reply(503, 'unavailable');
    }
  },

  async scheduled(_event: unknown, env: Env) {
    await Promise.all([expireReports(env), expireMail(env.REPORTS)]);
  },
};

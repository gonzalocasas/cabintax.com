import type { RateLimit } from '@cloudflare/workers-types';
import { submissionSchema, withdrawalSchema } from '../src/content/report.ts';
import { maxPhotos, maxPhotoChars } from '../src/content/images.ts';
import { storeReport, withdrawReport, expireReports, type Storage } from './storage.ts';

interface Env extends Storage {
  ASSETS: { fetch: typeof fetch };
  REPORT_LIMIT: RateLimit;
  INTAKE_ENABLED: string;
  ENVIRONMENT: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET?: string;
}

function enabled(env: Env) {
  return env.INTAKE_ENABLED === 'true' &&
    (env.ENVIRONMENT === 'local' || (env.ENVIRONMENT === 'production' && !!env.TURNSTILE_SITE_KEY && !!env.TURNSTILE_SECRET));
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

async function submit(env: Env, body: unknown, hostname: string) {
  const result = submissionSchema.safeParse(body);
  if (!result.success) return reply(400, 'invalid');
  const { receipt, report, consentVersion, challenge } = result.data;
  if (!await verifyChallenge(env, challenge, hostname)) return reply(403, 'challenge');
  const status = await storeReport(env, receipt, report, consentVersion);
  if (status === 'conflict') return reply(409, 'conflict');
  return reply(status === 'created' ? 201 : 200, 'received');
}

async function withdraw(env: Env, body: unknown) {
  const result = withdrawalSchema.safeParse(body);
  if (!result.success) return reply(400, 'invalid');
  return await withdrawReport(env, result.data.receipt) ? reply(200, 'withdrawn') : reply(404, 'unknown');
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    const intake = url.pathname === '/api/reports';
    if (!intake && url.pathname !== '/api/reports/withdraw') return reply(404, 'unknown');
    if (intake && request.method === 'GET') {
      if (!enabled(env)) return reply(200, 'closed');
      return Response.json({
        code: 'open', siteKey: env.ENVIRONMENT === 'production' ? env.TURNSTILE_SITE_KEY : undefined,
      }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (request.method !== 'POST') return reply(405, 'method');
    if (request.headers.get('Origin') !== url.origin) return reply(403, 'origin');
    if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return reply(415, 'format');
    if (intake && !enabled(env)) return reply(503, 'closed');
    try {
      // The address is used only for the edge rate limit. It is never written to D1.
      const address = request.headers.get('CF-Connecting-IP') || 'local';
      const key = (intake ? 'submit:' : 'withdraw:') + address;
      if (!(await env.REPORT_LIMIT.limit({ key })).success) return reply(429, 'limited');
      const body = await readBody(request, intake ? reportBytes + maxPhotos * maxPhotoChars : 256);
      return intake ? await submit(env, body, url.hostname) : await withdraw(env, body);
    } catch {
      return reply(503, 'unavailable');
    }
  },

  async scheduled(_event: unknown, env: Env) {
    await expireReports(env);
  },
};

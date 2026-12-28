import { createRemoteJWKSet, jwtVerify } from 'jose';
import { airlines, complaintStages, detailRequests, reportSchema, retentionDays, type Report } from '../src/content/report.ts';
import { activeReport as active } from './storage.ts';
import type { SendEmail } from '@cloudflare/workers-types';
import { isCleanPhoto, maxPhotos } from '../src/content/images.ts';
import type { Storage } from './storage.ts';

export interface AdminEnv extends Storage {
  ACCESS_ISSUER?: string;
  ACCESS_AUD?: string;
  ADMIN_EMAIL?: string;
  NOTIFICATIONS?: SendEmail;
  NOTIFICATION_FROM?: string;
}

const reportStates = { new: 'New', reviewed: 'Reviewed', excluded: 'Excluded' };
const mailStates = { new: 'New', working: 'In progress', resolved: 'Resolved' };
const pageSize = 20;
const keys = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

async function authorised(request: Request, env: AdminEnv) {
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  const { ACCESS_ISSUER: issuer, ACCESS_AUD: audience, ADMIN_EMAIL: owner } = env;
  if (!token || !issuer || !audience || !owner || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)) return false;
  let jwks = keys.get(issuer);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer));
    keys.set(issuer, jwks);
  }
  try {
    const { payload } = await jwtVerify(token, jwks, {
      algorithms: ['RS256'], issuer, audience, requiredClaims: ['exp', 'iat', 'email'],
    });
    return typeof payload.email === 'string' && payload.email.toLowerCase() === owner.toLowerCase();
  } catch {
    return false;
  }
}

function response(body: string, status = 200, location?: string) {
  const headers = new Headers({
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'private, no-store',
    // Native form POSTs send Origin: null under no-referrer, even on this site.
    'Referrer-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'none'; img-src data:; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  });
  if (location) headers.set('Location', location);
  return new Response(body, { status, headers });
}

function escape(value: unknown) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function page(title: string, content: string, mail = false) {
  return response(`<!doctype html><html lang="en"><head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${title} | Cabin Tax</title>
    <style>
      * { box-sizing:border-box }
      body { margin:0 auto 60px; width:min(92%,990px); background:#faf8ef; color:#191915; font:16px/1.5 system-ui,sans-serif }
      header, nav, form, .meta, .pagination { display:flex; align-items:center; gap:16px; flex-wrap:wrap }
      header { padding:24px 0; border-bottom:2px solid; justify-content:space-between }
      header strong { font-size:26px; letter-spacing:-.06em }
      nav { gap:22px }
      a { color:inherit; text-underline-offset:5px }
      nav a { font-weight:600; text-decoration:none }
      nav a[aria-current] { border-bottom:3px solid #ff5928 }
      h1 { font-size:clamp(38px,6vw,58px); line-height:1.1; letter-spacing:-.06em; margin:35px 0 24px }
      h2 { font-size:22px; line-height:1.25; letter-spacing:-.035em; margin:12px 0 4px }
      p { margin:8px 0 16px; overflow-wrap:anywhere }
      label { font-weight:600; display:grid; gap:4px; font-size:14px }
      form.filters { align-items:end; margin-bottom:20px }
      nav.tabs { gap:6px; margin:0 0 20px; border-bottom:1px solid #b8b5aa }
      .tabs a { padding:10px 14px; font-size:15px; border-bottom:3px solid transparent }
      .tabs a:hover { background:#efede4 }
      .tabs a[aria-current] { border-color:#ff5928; background:#efede4 }
      .tabs span { font-size:13px; color:#55544c; margin-left:6px; font-variant-numeric:tabular-nums }
      .tools { margin-top:14px; padding:12px 16px; background:#efede4; border-radius:6px }
      .tools form { align-items:end; margin:12px 0 }
      .tools label { min-width:0; max-width:100% }
      .tools p { font-size:15px }
      .tools summary { margin:0 }
      select, button { font:inherit; font-size:15px; padding:9px 12px; border:1px solid; border-radius:4px; background:#fffef9; color:inherit; max-width:100% }
      button { cursor:pointer; font-weight:600 }
      button:hover, .filters button { background:#191915; color:#faf8ef }
      article { padding:22px 0; border-top:1px solid #b8b5aa; overflow-wrap:anywhere }
      .meta { color:#55544c; font-size:14px }
      .meta strong { color:#191915; padding-left:10px; border-left:4px solid #ff5928 }
      time, .count { margin-left:auto }
      summary { cursor:pointer; font-weight:600; margin:12px 0 }
      dl { display:grid; grid-template-columns:1fr 2fr; gap:8px; margin:20px 0 }
      dt { color:#55544c }
      dd { margin:0 }
      .actions { margin:18px 0 0; gap:10px }
      .pagination { margin-top:20px }
      img { display:block; max-width:100%; margin:20px auto }
      .empty { border-top:1px solid; padding-top:22px }
      @media(max-width:520px){header,nav {gap:12px} nav{font-size:14px} .count {width:100%} .filters label {width:100%} dl {grid-template-columns:1fr} dd {margin-bottom:8px} .tabs a {padding:9px 6px;font-size:14px} .tools select {width:100%}}
    </style></head><body>
    <header><strong>Cabin Tax</strong><nav>
      <a href="/admin" ${mail ? '' : 'aria-current="page"'}>Reports</a>
      <a href="/admin?view=mail" ${mail ? 'aria-current="page"' : ''}>Privacy mail</a>
      <a href="/cdn-cgi/access/logout">Sign out</a>
    </nav></header>
    <main><h1>${title}</h1>${content}</main></body></html>`);
}

function actions(kind: 'report' | 'mail', id: string, status: string, target: string) {
  const states = kind === 'report' ? reportStates : mailStates;
  const buttons = Object.entries(states).filter(([key]) => key !== status)
    .map(([key, label]) => `<button name="next" value="${key}">${label}</button>`).join('');
  return `<form class="actions" method="post" action="${target}">
    <input type="hidden" name="kind" value="${kind}">
    <input type="hidden" name="id" value="${escape(id)}">
    <input type="hidden" name="previous" value="${escape(status)}">${buttons}</form>`;
}

function meta(status: string, time: number) {
  const date = new Date(time * 1000);
  return `<div class="meta"><strong>${escape(status)}</strong><time datetime="${date.toISOString()}">${date.toLocaleDateString('en-GB', { dateStyle: 'medium', timeZone: 'UTC' })}</time></div>`;
}

function reportDetails(report: Report) {
  const entries = [
    ['Fare', report.fare], ['Departure', report.departure], ['Stage', report.stage],
    ['Reason', report.reason], ['Bag check', report.check],
    ['Measurements', report.dimensionsCm && report.dimensionsCm.join(' × ') + ' cm'],
    ['Weight', report.weightKg && report.weightKg + ' kg'], ['Airline reply', report.response],
    ['Records', report.evidence.join(', ') || 'None listed'],
    ['Joint complaint', report.complaintPermission ? 'Permission recorded' : 'No permission'],
  ];
  return '<dl>' + entries.map(([key, value]) => `<dt>${key}</dt><dd>${escape(value ?? 'Unspecified')}</dd>`).join('') + '</dl>';
}

interface ReportRow {
  position: number;
  report: string;
  submitted_at: number;
  review_status: keyof typeof reportStates;
  has_photos: number;
  complaint_stage: keyof typeof complaintStages | null;
  details_needed: keyof typeof detailRequests | null;
  subscribed: number;
  notification_state: 'sending' | 'sent' | 'failed' | null;
}

function followUpTools(row: ReportRow, id: string, target: string) {
  const form = (kind: string, previous: string | null, fields: string) =>
    `<form method="post" action="${target}">
      <input type="hidden" name="kind" value="${kind}">
      <input type="hidden" name="id" value="${id}">
      <input type="hidden" name="previous" value="${previous ?? ''}">${fields}
    </form>`;
  const complaint = row.review_status === 'reviewed' ? form('complaint', row.complaint_stage, `
    <label>Joint complaint<select name="next">${options({ '': 'Not included', ...complaintStages }, row.complaint_stage ?? '')}</select></label>
    <button>Save progress</button>`) : '';
  const question = row.details_needed ? `<p>${detailRequests[row.details_needed]}</p>
    <p>Reply reference <strong>CT-${id.split('-').slice(1, 3).join('-')}</strong></p>
    ${form('details', row.details_needed, '<button name="next" value="">Clear request</button>')}` :
    form('details', null, `<label>Ask for<select name="next">
      ${options({ fare: 'Fare and allowance', charge: 'Fee and payment', measurement: 'Bag measurements', evidence: 'Available records' }, '')}
    </select></label><button>Request details</button>`);
  const notice = row.notification_state === 'sent' ? 'Email sent' : row.notification_state === 'failed' ? 'Email could not be sent'
    : row.notification_state === 'sending' ? 'Email pending' : row.subscribed ? 'Email notification requested' : 'Passenger can check online';
  return `<details class="tools"><summary>Complaint and follow-up</summary>
    ${complaint || '<p>Mark the report as reviewed to record complaint progress.</p>'}
    ${question}<p>${notice}</p>
  </details>`;
}

function reportCard(row: ReportRow, target: string) {
  const report = reportSchema.parse(JSON.parse(row.report));
  const charge = report.amount ? report.amount.toFixed(2) + ' ' + report.currency : '';
  const id = row.position + '-' + report.id;
  return `<article>
    ${meta(reportStates[row.review_status], row.submitted_at)}
    <h2>${escape(report.airline)} · ${escape(report.month)}</h2>
    <p>${escape([report.outcome, charge, report.reason, report.stage].filter(Boolean).join(' · '))}</p>
    ${row.complaint_stage ? `<p>Joint complaint · ${complaintStages[row.complaint_stage]}</p>` : ''}
    ${row.details_needed ? '<p><strong>More details requested</strong></p>' : ''}
    <details><summary>Report details</summary>${reportDetails(report)}</details>
    ${row.has_photos ? `<a href="/admin?photos=${id}">Review redacted photos ↗</a>` : ''}
    ${actions('report', id, row.review_status, target)}
    ${row.review_status !== 'excluded' ? followUpTools(row, id, target) : ''}
  </article>`;
}

function options(values: Record<string,string>, current: string) {
  return Object.entries(values).map(([value, label]) =>
    `<option value="${escape(value)}" ${value === current ? 'selected' : ''}>${escape(label)}</option>`).join('');
}

function dashboardUrl(mail: boolean, status: string, airline: string, before?: number) {
  const params = new URLSearchParams();
  if (mail) params.set('view', 'mail');
  if (status || mail) params.set('status', status);
  if (airline) params.set('airline', airline);
  if (before) params.set('before', String(before));
  return '/admin' + (params.size ? '?' + params : '');
}

interface MailRow {
  position: number;
  id: string;
  sender: string;
  received_at: number;
  subject: string;
  status: keyof typeof mailStates;
  message_id: string | null;
}

function mailCard(item: MailRow, target: string) {
  const search = item.message_id ? 'rfc822msgid:' + item.message_id : 'from:' + item.sender;
  return `<article>${meta(mailStates[item.status], item.received_at)}
    <h2 dir="auto">${escape(item.subject)}</h2><p dir="auto">${escape(item.sender)}</p>
    <a href="https://mail.google.com/mail/u/0/#search/${escape(encodeURIComponent(search))}" target="_blank" rel="noreferrer noopener">Find in Gmail ↗</a>
    ${actions('mail', item.id, item.status, target)}</article>`;
}

async function dashboard(url: URL, env: AdminEnv) {
  const mail = url.searchParams.get('view') === 'mail';
  const states = mail ? mailStates : reportStates;
  const status = url.searchParams.get('status') ?? (mail ? 'new' : '');
  const airline = mail ? '' : url.searchParams.get('airline') || '';
  const before = Number(url.searchParams.get('before') || Number.MAX_SAFE_INTEGER);
  if (!Number.isSafeInteger(before) || before < 1 || (status && !Object.hasOwn(states, status))
      || (airline && !airlines.some(name => name === airline))) return response('Invalid filter', 400);

  const column = mail ? 'status' : 'review_status';
  const from = mail
    ? ' FROM privacy_mail WHERE received_at > unixepoch() - ' + retentionDays * 86400
    : ' FROM reports WHERE ' + active + (airline ? " AND json_extract(report, '$.airline') = ?" : '');
  const params = airline ? [airline] : [];
  const fields = mail
    ? 'id, sender, received_at, subject, status, message_id'
    : 'report, submitted_at, review_status, complaint_stage, details_needed, notification_state, contact_email IS NOT NULL AS subscribed, photo_key IS NOT NULL AS has_photos';
  const [counts, rows] = await Promise.all([
    env.REPORTS.prepare('SELECT ' + column + ' AS state, count(*) AS n' + from + ' GROUP BY ' + column)
      .bind(...params).all<{ state: string; n: number }>(),
    env.REPORTS.prepare('SELECT rowid AS position, ' + fields + from + (status ? ' AND ' + column + ' = ?' : '') +
      ' AND rowid < ? ORDER BY rowid DESC LIMIT ?').bind(...params, ...(status ? [status] : []), before, pageSize + 1)
      .all<ReportRow | MailRow>(),
  ]);

  const totals = new Map(counts.results.map(row => [row.state, row.n]));
  totals.set('', counts.results.reduce((sum, row) => sum + row.n, 0));
  const tabs = Object.entries({ '': 'All', ...states }).map(([key, label]) =>
    `<a href="${escape(dashboardUrl(mail, key, airline))}" ${key === status ? 'aria-current="page"' : ''}>
      ${label}<span>${totals.get(key) ?? 0}</span></a>`).join('');
  const filters = mail ? '' : `<form class="filters" action="/admin">
    <input type="hidden" name="status" value="${escape(status)}">
    <label>Airline<select name="airline">${options({ '': 'All airlines', ...Object.fromEntries(airlines.map(name => [name, name])) }, airline)}</select></label>
    <button>Filter</button>${airline ? `<a href="${escape(dashboardUrl(false, status, ''))}">Clear airline</a>` : ''}
  </form>`;
  const target = escape(dashboardUrl(mail, status, airline, url.searchParams.has('before') ? before : undefined));
  const cards = rows.results.slice(0, pageSize).map(row => 'report' in row ? reportCard(row, target) : mailCard(row, target));
  const nav = `<nav class="pagination">${url.searchParams.has('before') ? `<a href="${escape(dashboardUrl(mail, status, airline))}">Newest entries</a>` : ''}
    ${rows.results.length > pageSize ? `<a href="${escape(dashboardUrl(mail, status, airline, rows.results[pageSize - 1].position))}">Older entries →</a>` : ''}</nav>`;
  return page(mail ? 'Privacy mail' : 'Passenger reports',
    `<nav class="tabs" aria-label="Status">${tabs}</nav>` + filters +
    (cards.join('') || `<p class="empty">No ${mail ? 'messages' : 'reports'} in this view.</p>`) + nav, mail);
}

function reportKey(id: string) {
  const parts = id.match(/^(\d+)-([a-f0-9-]{36})$/i);
  return parts && Number.isSafeInteger(Number(parts[1])) ? [Number(parts[1]), parts[2]] : null;
}

async function photos(id: string, env: AdminEnv) {
  const key = reportKey(id);
  if (!key) return response('Invalid report', 400);
  const lookup = env.REPORTS.prepare('SELECT photo_key FROM reports WHERE ' + active +
    " AND rowid = ? AND json_extract(report, '$.id') = ?").bind(...key);
  const path = await lookup.first<string>('photo_key');
  if (!path || !/^reports\/[a-f0-9-]{36}$/.test(path)) return response('Photos unavailable', 404);
  const object = await env.EVIDENCE.get(path);
  if (!object || await lookup.first<string>('photo_key') !== path) return response('Photos unavailable', 404);
  const images = await object.json<string[]>();
  if (!Array.isArray(images) || images.length > maxPhotos || !images.every(isCleanPhoto)) return response('Invalid photos', 422);
  return page('Redacted photos', '<a href="/admin">← Back to reports</a>' +
    images.map((image, index) => `<img alt="Redacted photo ${index + 1}" src="data:image/jpeg;base64,${image}">`).join(''));
}

async function notify(env: AdminEnv, key: (string | number)[], question: string) {
  if (!env.NOTIFICATIONS || !env.NOTIFICATION_FROM) return;
  const match = active + " AND rowid = ? AND json_extract(report, '$.id') = ?";
  const email = await env.REPORTS.prepare(
    "UPDATE reports SET notification_state = 'sending' WHERE " + match +
    ' AND details_needed = ? AND contact_email IS NOT NULL AND notification_state IS NULL RETURNING contact_email'
  ).bind(...key, question).first<string>('contact_email');
  if (!email) return;
  let result = 'sent';
  try {
    await env.NOTIFICATIONS.send({
      from: env.NOTIFICATION_FROM, to: email, replyTo: 'privacy@cabintax.com',
      subject: 'Cabin Tax needs more details',
      text: 'We need more details to proceed with a joint complaint. Use your private report code at https://cabintax.com/report/status/ to see the request or stop notifications. Keep your code private.',
    });
  } catch {
    result = 'failed';
  }
  await env.REPORTS.prepare("UPDATE reports SET notification_state = ? WHERE " + match +
    " AND notification_state = 'sending'").bind(result, ...key).run();
}

async function update(request: Request, env: AdminEnv) {
  if (request.headers.get('Origin') !== new URL(request.url).origin ||
      request.headers.get('Content-Type')?.split(';')[0] !== 'application/x-www-form-urlencoded' ||
      Number(request.headers.get('Content-Length')) > 512) return response('Forbidden', 403);
  const data = new URLSearchParams(await request.text());
  const id = data.get('id') || '';
  const from = data.get('previous') || '';
  const next = data.get('next') || '';
  const kind = data.get('kind');
  const mail = kind === 'mail';
  const states = { mail: mailStates, report: reportStates, complaint: complaintStages, details: detailRequests };
  if (!kind || !Object.hasOwn(states, kind)) return response('Invalid action', 400);
  const allowed = states[kind as keyof typeof states];
  const optional = kind === 'complaint' || kind === 'details';
  if (![from, next].every(value => (optional && !value) || Object.hasOwn(allowed, value))) return response('Invalid status', 400);
  const key = mail ? [id] : reportKey(id);
  if (!key || (mail && !/^(?:[a-f0-9]{64}|[a-f0-9-]{36})$/.test(id))) return response('Invalid ID', 400);
  const match = active + " AND rowid = ? AND json_extract(report, '$.id') = ?";
  const statements = {
    mail: 'UPDATE privacy_mail SET status = ? WHERE status = ? AND id = ? AND received_at > unixepoch() - ' + retentionDays * 86400,
    report: "UPDATE reports SET review_status = ?1, details_needed = CASE WHEN ?1 = 'excluded' THEN NULL ELSE details_needed END WHERE review_status = ? AND " + match,
    complaint: "UPDATE reports SET complaint_stage = ? WHERE complaint_stage IS ? AND review_status = 'reviewed' AND " + match,
    details: "UPDATE reports SET details_needed = ? WHERE details_needed IS ? AND review_status <> 'excluded' AND " + match,
  };
  const result = await env.REPORTS.prepare(statements[kind as keyof typeof statements]).bind(next || null, from || null, ...key).run();
  if (!result.meta.changes) return response('This entry changed or expired. Refresh the dashboard.', 409);
  if (kind === 'details' && next) await notify(env, key, next);
  const url = new URL(request.url);
  return response('', 303, '/admin' + (url.search || (mail ? '?view=mail' : '')));
}

export async function admin(request: Request, env: AdminEnv) {
  if (!await authorised(request, env)) return response('Access denied', 403);
  const url = new URL(request.url);
  try {
    if (request.method === 'POST') return await update(request, env);
    if (request.method !== 'GET') return response('Method not allowed', 405);
    if (url.searchParams.has('photos')) return await photos(url.searchParams.get('photos')!, env);
    return await dashboard(url, env);
  } catch {
    return response('The inbox is temporarily unavailable.', 503);
  }
}

import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { retentionDays } from '../src/content/report.ts';

const args = process.argv.slice(2);
if (args.length && (args.length !== 1 || args[0] !== '--remote')) {
  throw new Error('Use npm run office for local mail or npm run office -- --remote for production.');
}
const remote = args[0] === '--remote';
const target = remote ? ['--remote', '--env', 'production'] : ['--local'];
const run = promisify(execFile);
const session = '/' + randomBytes(32).toString('hex');
const statuses = { new: 'New', working: 'In progress', resolved: 'Resolved' };

async function query(sql) {
  const { stdout } = await run('node_modules/.bin/wrangler', [
    'd1', 'execute', 'REPORTS', ...target, '--json', '--command', sql,
  ], { timeout: 20000, maxBuffer: 2 * 1024 * 1024 });
  const [result] = JSON.parse(stdout);
  if (!result.success) throw new Error('Database error');
  return result.results;
}

function escape(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function card(item) {
  const date = new Date(item.received_at * 1000).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const search = item.message_id ? 'rfc822msgid:' + item.message_id : 'from:' + item.sender;
  const gmail = 'https://mail.google.com/mail/u/0/#search/' + encodeURIComponent(search);
  const actions = Object.entries(statuses).filter(([key]) => key !== item.status).map(([key, label]) =>
    `<button name="next" value="${key}">${label}</button>`).join('');
  return `<article>
    <div class="meta"><strong>${statuses[item.status]}</strong><time>${date}</time></div>
    <h2 dir="auto">${escape(item.subject)}</h2>
    <p dir="auto">${escape(item.sender || 'Unknown sender')}</p>
    <form method="post" action="${session}/status">
      <input type="hidden" name="id" value="${escape(item.id)}">
      <input type="hidden" name="previous" value="${item.status}">
      <a href="${escape(gmail)}" target="_blank" rel="noreferrer noopener">Find in Gmail ↗</a>
      ${actions}
    </form>
  </article>`;
}

async function inbox(filter) {
  const where = filter === 'resolved' ? "status = 'resolved'" : "status <> 'resolved'";
  const messages = await query(`SELECT id, received_at, sender, subject, message_id, status
    FROM privacy_mail WHERE ${where} AND received_at > unixepoch() - ${retentionDays * 86400}
    ORDER BY received_at DESC, id DESC LIMIT 100`);
  const links = ['open', 'resolved'].map(key =>
    `<a href="${session}/${key}" aria-current="${filter === key ? 'page' : 'false'}">${key === 'open' ? 'Open' : 'Resolved'}</a>`
  ).join('');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Privacy inbox | Cabin Tax</title>
  <style>
    body { margin: 5vh auto; width: min(90%, 840px); background: #faf8ef; color: #191915; font: 16px/1.5 system-ui, sans-serif; }
    h1 { font-size: clamp(38px, 7vw, 62px); letter-spacing: -.06em; margin: 8px 0 20px; }
    h2 { font-size: 21px; line-height: 1.3; letter-spacing: -.025em; margin: 12px 0 3px; }
    p { margin: 0 0 16px; }
    nav, form, .meta { display: flex; align-items: center; flex-wrap: wrap; gap: 14px; }
    nav { padding-bottom: 14px; border-bottom: 2px solid; }
    a { color: inherit; text-underline-offset: 4px; }
    nav a { text-decoration: none; font-weight: 650; }
    nav a[aria-current=page] { border-bottom: 3px solid #ff5928; }
    nav span, time { margin-left: auto; color: #5d5c53; font-size: 14px; }
    article { padding: 24px 0; border-bottom: 1px solid #c8c6bb; overflow-wrap: anywhere; }
    .meta strong { border-left: 4px solid #ff5928; padding-left: 10px; font-size: 14px; }
    form a { margin-right: auto; }
    button { font: inherit; cursor: pointer; border: 1px solid; border-radius: 4px; padding: 6px 14px; background: transparent; }
    button:hover { background: #191915; color: #faf8ef; }
    .empty { padding-block: 28px; }
  </style>
</head>
<body>
  <strong>Cabin Tax · ${remote ? 'Production' : 'Local'}</strong>
  <h1>Privacy inbox</h1>
  <nav>${links}<span>${messages.length === 100 ? 'Latest 100' : messages.length} messages</span></nav>
  ${messages.map(card).join('') || '<p class="empty">No messages in this view.</p>'}
</body>
</html>`;
}

async function update(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 512) return false;
  }
  const data = new URLSearchParams(body);
  const id = data.get('id');
  const previous = data.get('previous');
  const next = data.get('next');
  // Wrangler's CLI accepts SQL strings. Only interpolate validated IDs and enum values.
  if (!/^(?:[a-f0-9]{64}|[a-f0-9-]{36})$/.test(id) || !Object.hasOwn(statuses, previous) || !Object.hasOwn(statuses, next)) return false;
  await query(`UPDATE privacy_mail SET status = '${next}' WHERE id = '${id}' AND status = '${previous}'`);
  return true;
}

const server = createServer(async (request, response) => {
  const host = '127.0.0.1:' + server.address().port;
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (request.headers.host !== host) return response.writeHead(403).end();
  try {
    if (request.method === 'GET' && [session + '/open', session + '/resolved'].includes(request.url)) {
      return response.end(await inbox(request.url.split('/').at(-1)));
    }
    if (request.method === 'POST' && request.url === session + '/status') {
      if (request.headers.origin !== 'http://' + host || !await update(request)) return response.writeHead(403).end();
      return response.writeHead(303, { Location: session + '/open' }).end();
    }
    response.writeHead(404).end();
  } catch {
    response.writeHead(503).end('Inbox unavailable. Check Wrangler access and database migrations.');
  }
});

server.listen(0, '127.0.0.1', () => {
  console.log('Private inbox · ' + (remote ? 'Production' : 'Local'));
  console.log('Open http://127.0.0.1:' + server.address().port + session + '/open');
  console.log('Keep this link private. Stop the inbox with Ctrl+C.');
});

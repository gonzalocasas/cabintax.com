import type { ForwardableEmailMessage } from '@cloudflare/workers-types';
import { retentionDays } from '../src/content/report.ts';
import { digest, type Storage } from './storage.ts';

interface MailEnv {
  REPORTS: Storage['REPORTS'];
  PRIVACY_FORWARD_TO?: string;
}

export async function expireMail(db: Storage['REPORTS']) {
  await db.prepare('DELETE FROM privacy_mail WHERE received_at <= unixepoch() - ?')
    .bind(retentionDays * 86400).run();
}

async function recordMail(message: ForwardableEmailMessage, db: Storage['REPORTS']) {
  const sender = message.from.slice(0, 320);
  const subject = message.headers.get('subject')?.slice(0, 512) || '(No subject)';
  const header = message.headers.get('message-id')?.trim();
  const messageId = header && header.length <= 512 ? header.replace(/^<|>$/g, '') : null;
  // A repeated delivery must preserve the operator's existing status.
  const id = messageId ? await digest(JSON.stringify([sender, messageId])) : crypto.randomUUID();
  await db.prepare(
    'INSERT INTO privacy_mail (id, sender, subject, message_id) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING'
  ).bind(id, sender, subject, messageId).run();
}

export async function handleMail(message: ForwardableEmailMessage, env: MailEnv) {
  if (message.to.toLowerCase() !== 'privacy@cabintax.com') {
    message.setReject('Unknown recipient');
    return;
  }
  if (!env.PRIVACY_FORWARD_TO) throw new Error('Missing forwarding destination');
  // Forward the original untouched. A failed database write must never cause
  // the sender to retry an email that Gmail has already accepted.
  await message.forward(env.PRIVACY_FORWARD_TO);
  try {
    await recordMail(message, env.REPORTS);
  } catch {
    console.error('Could not index a forwarded privacy email.');
  }
}

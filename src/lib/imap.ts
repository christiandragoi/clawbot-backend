import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import type { ParsedMail } from 'mailparser';
import { query, queryOne } from '../db/client';
import CryptoJS from 'crypto-js';

const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'changeme-32-char-key!!!!!!!!!!!!';

function decrypt(c: string) {
  try {
    return CryptoJS.AES.decrypt(c, ENCRYPTION_KEY).toString(CryptoJS.enc.Utf8);
  } catch {
    return '';
  }
}

async function getImapConfig() {
  const rows = await query<{ key: string; value_encrypted: string }>(
    `SELECT key, value_encrypted
     FROM settings
     WHERE key IN ('imap_host','imap_port','imap_secure','imap_user','imap_pass')`
  );

  const cfg: Record<string, string> = {};
  for (const r of rows) cfg[r.key] = decrypt(r.value_encrypted);

  return {
    host: cfg.imap_host || process.env.IMAP_HOST || 'imap.hostinger.com',
    port: parseInt(cfg.imap_port || process.env.IMAP_PORT || '993', 10),
    secure: (cfg.imap_secure || process.env.IMAP_SECURE || 'true') === 'true',
    user: cfg.imap_user || process.env.IMAP_USER || '',
    pass: cfg.imap_pass || process.env.IMAP_PASS || '',
  };
}

function getFirstAddress(field: any): string {
  if (!field) return '';
  const list = Array.isArray(field) ? field : [field];
  return list[0]?.address || '';
}

export async function pollInbox(): Promise<number> {
  const cfg = await getImapConfig();
  if (!cfg.user || !cfg.pass) {
    console.warn('[imap] Credentials not configured — skipping poll');
    return 0;
  }

  const client = new ImapFlow({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: { user: cfg.user, pass: cfg.pass },
    logger: false,
  });

  let newMessages = 0;

  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');

    try {
      for await (const msg of client.fetch({ seen: false }, { envelope: true, source: true })) {
        const raw = msg.source;
        if (!raw) continue;

        const parsed: ParsedMail = await simpleParser(raw);

        const messageIdHeader = parsed.messageId ?? null;
        const inReplyTo = parsed.inReplyTo ?? null;
        const from = getFirstAddress(parsed.from);
        const to = getFirstAddress(parsed.to);
        const subject = parsed.subject ?? '';
        const bodyText = parsed.text ?? '';

        let conv =
          inReplyTo
            ? await queryOne<{ id: string; status: string }>(
                `SELECT c.id, c.status
                 FROM conversations c
                 JOIN messages m ON m.conversation_id = c.id
                 WHERE m.message_id_header = $1
                 LIMIT 1`,
                [inReplyTo]
              )
            : undefined;

        if (!conv) {
          const normalizedSubject = subject.replace(/^(re:|fwd?:|aw:)\s*/gi, '').trim();
          conv = await queryOne<{ id: string; status: string }>(
            `SELECT id, status
             FROM conversations
             WHERE mailbox = $1
               AND lower(regexp_replace(subject, '^(re:|fwd?:|aw:)\\s*', '', 'ig')) = lower($2)
             ORDER BY last_message_at DESC
             LIMIT 1`,
            [cfg.user, normalizedSubject]
          );
        }

        if (!conv) {
          conv = await queryOne<{ id: string; status: string }>(
            `INSERT INTO conversations (mailbox, subject, status)
             VALUES ($1, $2, 'open')
             RETURNING id, status`,
            [cfg.user, subject]
          );
        }

        if (!conv) continue;

        await query(
          `INSERT INTO messages
             (conversation_id, direction, from_addr, to_addr, message_id_header, in_reply_to, subject, body_text)
           VALUES
             ($1,'inbound',$2,$3,$4,$5,$6,$7)
           ON CONFLICT DO NOTHING`,
          [conv.id, from, to, messageIdHeader, inReplyTo, subject, bodyText.substring(0, 10000)]
        );

        await query(`UPDATE conversations SET last_message_at = NOW() WHERE id = $1`, [conv.id]);

        const convFull = await queryOne<{ target_id: string | null }>(
          'SELECT target_id FROM conversations WHERE id = $1',
          [conv.id]
        );

        if (convFull?.target_id) {
          const stopped = await query<{ id: string }>(
            `UPDATE campaign_enrollments
             SET status = 'replied', stopped_at = NOW(), stop_reason = 'reply_detected'
             WHERE target_id = $1 AND status = 'active'
             RETURNING id`,
            [convFull.target_id]
          );

          if (stopped.length > 0) {
            console.log(
              `[imap] Stopped ${stopped.length} enrollments for target ${convFull.target_id} (reply received)`
            );
          }
        }

        await client.messageFlagsAdd(msg.uid, ['\\Seen'], { uid: true });
        newMessages++;
      }
    } finally {
      lock.release();
    }

    await client.logout();
  } catch (err: any) {
    console.error('[imap] Poll error:', err?.message || err);
  }

  return newMessages;
}
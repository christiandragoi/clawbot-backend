import nodemailer from 'nodemailer';
import type Mail from 'nodemailer/lib/mailer';
import { queryOne, query } from '../db/client';
import CryptoJS from 'crypto-js';

const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'changeme-32-char-key!!!!!!!!!!!!';

function decrypt(ciphertext: string): string {
    try {
        return CryptoJS.AES.decrypt(ciphertext, ENCRYPTION_KEY).toString(CryptoJS.enc.Utf8);
    } catch { return ''; }
}

async function getSmtpConfig() {
    const rows = await query<{ key: string; value_encrypted: string }>(
        `SELECT key, value_encrypted FROM settings WHERE key IN ('smtp_host','smtp_port','smtp_secure','smtp_user','smtp_pass')`
    );
    const cfg: Record<string, string> = {};
    for (const r of rows) cfg[r.key] = decrypt(r.value_encrypted);

    // Fallback to env variables if DB has nothing
    return {
        host: cfg.smtp_host || process.env.SMTP_HOST || 'smtp.hostinger.com',
        port: parseInt(cfg.smtp_port || process.env.SMTP_PORT || '465'),
        secure: (cfg.smtp_secure || process.env.SMTP_SECURE || 'true') === 'true',
        user: cfg.smtp_user || process.env.SMTP_USER || '',
        pass: cfg.smtp_pass || process.env.SMTP_PASS || '',
    };
}

export interface SendMailOptions {
    to: string;
    subject: string;
    text: string;
    html?: string;
    inReplyTo?: string;
    references?: string;
    messageId?: string;
}

export async function sendMail(opts: SendMailOptions): Promise<{ messageId: string }> {
    const cfg = await getSmtpConfig();

    if (!cfg.user || !cfg.pass) {
        throw new Error('SMTP credentials not configured. Add them via Settings.');
    }

    const transporter = nodemailer.createTransport({
        host: cfg.host,
        port: cfg.port,
        secure: cfg.secure,
        auth: { user: cfg.user, pass: cfg.pass },
    });

    const mailOptions: Mail.Options = {
        from: cfg.user,
        to: opts.to,
        subject: opts.subject,
        text: opts.text,
        html: opts.html || opts.text.replace(/\n/g, '<br>'),
    };

    if (opts.inReplyTo) mailOptions.inReplyTo = opts.inReplyTo;
    if (opts.references) mailOptions.references = opts.references;

    const info = await transporter.sendMail(mailOptions);
    return { messageId: info.messageId };
}

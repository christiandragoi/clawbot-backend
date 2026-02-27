import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { query, queryOne } from '../db/client';
import CryptoJS from 'crypto-js';

const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'changeme-32-char-key!!!!!!!!!!!!';

function encrypt(val: string): string {
    return CryptoJS.AES.encrypt(val, ENCRYPTION_KEY).toString();
}

function decrypt(ciphertext: string): string {
    try {
        const bytes = CryptoJS.AES.decrypt(ciphertext, ENCRYPTION_KEY);
        return bytes.toString(CryptoJS.enc.Utf8);
    } catch {
        return '';
    }
}

export async function settingsRouter(app: FastifyInstance) {
    // GET /api/settings — returns settings, NEVER returns encrypted values for sensitive keys
    app.get('/', async (_req, reply) => {
        const rows = await query<{ key: string; value_encrypted: string }>('SELECT key, value_encrypted FROM settings');
        const result: Record<string, any> = {};
        const SENSITIVE = ['smtp_pass', 'imap_pass'];

        for (const row of rows) {
            const decrypted = decrypt(row.value_encrypted);
            if (SENSITIVE.includes(row.key)) {
                result[row.key] = decrypted ? '••••••••' : '';
            } else {
                try { result[row.key] = JSON.parse(decrypted); }
                catch { result[row.key] = decrypted; }
            }
        }
        return reply.send(result);
    });

    // PUT /api/settings — upsert one or many settings
    app.put('/', async (req, reply) => {
        const body = z.record(z.unknown()).parse(req.body);
        for (const [key, value] of Object.entries(body)) {
            const str = typeof value === 'string' ? value : JSON.stringify(value);
            const enc = encrypt(str);
            await query(
                `INSERT INTO settings (key, value_encrypted, updated_at)
         VALUES ($1,$2,NOW())
         ON CONFLICT (key) DO UPDATE SET value_encrypted = EXCLUDED.value_encrypted, updated_at = NOW()`,
                [key, enc]
            );
        }
        return reply.send({ ok: true });
    });

    // GET /api/settings/internal — for use by backend jobs only (returns actual values)
    // This route should be secured / not exposed via nginx to public
    app.get('/internal', async (_req, reply) => {
        const rows = await query<{ key: string; value_encrypted: string }>('SELECT key, value_encrypted FROM settings');
        const result: Record<string, any> = {};
        for (const row of rows) {
            const decrypted = decrypt(row.value_encrypted);
            try { result[row.key] = JSON.parse(decrypted); }
            catch { result[row.key] = decrypted; }
        }
        return reply.send(result);
    });
}

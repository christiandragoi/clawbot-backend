"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.settingsRouter = settingsRouter;
const zod_1 = require("zod");
const client_1 = require("../db/client");
const crypto_js_1 = __importDefault(require("crypto-js"));
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'changeme-32-char-key!!!!!!!!!!!!';
function encrypt(val) {
    return crypto_js_1.default.AES.encrypt(val, ENCRYPTION_KEY).toString();
}
function decrypt(ciphertext) {
    try {
        const bytes = crypto_js_1.default.AES.decrypt(ciphertext, ENCRYPTION_KEY);
        return bytes.toString(crypto_js_1.default.enc.Utf8);
    }
    catch {
        return '';
    }
}
async function settingsRouter(app) {
    // GET /api/settings — returns settings, NEVER returns encrypted values for sensitive keys
    app.get('/', async (_req, reply) => {
        const rows = await (0, client_1.query)('SELECT key, value_encrypted FROM settings');
        const result = {};
        const SENSITIVE = ['smtp_pass', 'imap_pass'];
        for (const row of rows) {
            const decrypted = decrypt(row.value_encrypted);
            if (SENSITIVE.includes(row.key)) {
                result[row.key] = decrypted ? '••••••••' : '';
            }
            else {
                try {
                    result[row.key] = JSON.parse(decrypted);
                }
                catch {
                    result[row.key] = decrypted;
                }
            }
        }
        return reply.send(result);
    });
    // PUT /api/settings — upsert one or many settings
    app.put('/', async (req, reply) => {
        const body = zod_1.z.record(zod_1.z.unknown()).parse(req.body);
        for (const [key, value] of Object.entries(body)) {
            const str = typeof value === 'string' ? value : JSON.stringify(value);
            const enc = encrypt(str);
            await (0, client_1.query)(`INSERT INTO settings (key, value_encrypted, updated_at)
         VALUES ($1,$2,NOW())
         ON CONFLICT (key) DO UPDATE SET value_encrypted = EXCLUDED.value_encrypted, updated_at = NOW()`, [key, enc]);
        }
        return reply.send({ ok: true });
    });
    // GET /api/settings/internal — for use by backend jobs only (returns actual values)
    // This route should be secured / not exposed via nginx to public
    app.get('/internal', async (_req, reply) => {
        const rows = await (0, client_1.query)('SELECT key, value_encrypted FROM settings');
        const result = {};
        for (const row of rows) {
            const decrypted = decrypt(row.value_encrypted);
            try {
                result[row.key] = JSON.parse(decrypted);
            }
            catch {
                result[row.key] = decrypted;
            }
        }
        return reply.send(result);
    });
}
//# sourceMappingURL=settings.js.map
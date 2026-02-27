"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendMail = sendMail;
const nodemailer_1 = __importDefault(require("nodemailer"));
const client_1 = require("../db/client");
const crypto_js_1 = __importDefault(require("crypto-js"));
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'changeme-32-char-key!!!!!!!!!!!!';
function decrypt(ciphertext) {
    try {
        return crypto_js_1.default.AES.decrypt(ciphertext, ENCRYPTION_KEY).toString(crypto_js_1.default.enc.Utf8);
    }
    catch {
        return '';
    }
}
async function getSmtpConfig() {
    const rows = await (0, client_1.query)(`SELECT key, value_encrypted FROM settings WHERE key IN ('smtp_host','smtp_port','smtp_secure','smtp_user','smtp_pass')`);
    const cfg = {};
    for (const r of rows)
        cfg[r.key] = decrypt(r.value_encrypted);
    // Fallback to env variables if DB has nothing
    return {
        host: cfg.smtp_host || process.env.SMTP_HOST || 'smtp.hostinger.com',
        port: parseInt(cfg.smtp_port || process.env.SMTP_PORT || '465'),
        secure: (cfg.smtp_secure || process.env.SMTP_SECURE || 'true') === 'true',
        user: cfg.smtp_user || process.env.SMTP_USER || '',
        pass: cfg.smtp_pass || process.env.SMTP_PASS || '',
    };
}
async function sendMail(opts) {
    const cfg = await getSmtpConfig();
    if (!cfg.user || !cfg.pass) {
        throw new Error('SMTP credentials not configured. Add them via Settings.');
    }
    const transporter = nodemailer_1.default.createTransport({
        host: cfg.host,
        port: cfg.port,
        secure: cfg.secure,
        auth: { user: cfg.user, pass: cfg.pass },
    });
    const mailOptions = {
        from: cfg.user,
        to: opts.to,
        subject: opts.subject,
        text: opts.text,
        html: opts.html || opts.text.replace(/\n/g, '<br>'),
    };
    if (opts.inReplyTo)
        mailOptions.inReplyTo = opts.inReplyTo;
    if (opts.references)
        mailOptions.references = opts.references;
    const info = await transporter.sendMail(mailOptions);
    return { messageId: info.messageId };
}
//# sourceMappingURL=mailer.js.map
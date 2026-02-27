"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// src/server.ts
const express_1 = __importDefault(require("express"));
const imap_1 = require("./lib/imap");
const app = (0, express_1.default)();
const PORT = parseInt(process.env.PORT || '3000', 10);
// Simple homepage with login placeholder
app.get('/', (req, res) => {
    res.send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Clawbot Login</title>
      <style>
        body { font-family: Arial, sans-serif; max-width: 600px; margin: 50px auto; padding: 20px; }
        .card { background: #f9f9f9; padding: 2rem; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
        h1 { color: #333; }
        .status { color: green; font-weight: bold; }
      </style>
    </head>
    <body>
      <div class="card">
        <h1>🔐 Clawbot Admin</h1>
        <p>Status: <span class="status">Background worker running</span></p>
        <p>IMAP polling active every 30 seconds.</p>
        <p><em>Note: Full login UI coming soon!</em></p>
      </div>
    </body>
    </html>
  `);
});
// Health check endpoint
app.get('/health', (req, res) => {
    res.json({ status: 'OK', time: new Date().toISOString() });
});
// Start server
app.listen(PORT, '0.0.0.0', () => {
    console.log(`🌐 Web server running on port ${PORT}`);
    console.log(`➡️  Visit: http://localhost:${PORT}`);
    // Start background IMAP poller
    (0, imap_1.pollInbox)().catch(console.error);
    setInterval(async () => {
        try {
            await (0, imap_1.pollInbox)();
        }
        catch (err) {
            console.error('[poll] Error:', err);
        }
    }, 30_000);
});
//# sourceMappingURL=server.js.map
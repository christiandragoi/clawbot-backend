"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// src/index.ts
const imap_1 = require("./lib/imap");
console.log('[app] Starting IMAP poller...');
// Run once immediately
(0, imap_1.pollInbox)().catch(console.error);
// Then run every 30 seconds
setInterval(async () => {
    try {
        const count = await (0, imap_1.pollInbox)();
        if (count > 0) {
            console.log(`[app] Processed ${count} new message(s)`);
        }
    }
    catch (err) {
        console.error('[app] Polling error:', err);
    }
}, 30_000);
//# sourceMappingURL=index.js.map
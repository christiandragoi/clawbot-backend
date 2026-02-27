"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runInboxSync = runInboxSync;
const imap_1 = require("../lib/imap");
async function runInboxSync() {
    try {
        const count = await (0, imap_1.pollInbox)();
        if (count > 0) {
            console.log(`[inboxSync] Processed ${count} new messages`);
        }
    }
    catch (err) {
        console.error('[inboxSync] Error:', err.message);
    }
}
//# sourceMappingURL=inboxSync.js.map
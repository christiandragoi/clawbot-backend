"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.startJobs = startJobs;
exports.triggerRoleDiscovery = triggerRoleDiscovery;
const node_cron_1 = __importDefault(require("node-cron"));
const roleDiscovery_1 = require("./roleDiscovery");
const inboxSync_1 = require("./inboxSync");
const campaignSender_1 = require("./campaignSender");
let jobsRunning = false;
function startJobs() {
    // ─── Role Discovery: every day at 06:00 ─────────────────────────────────
    node_cron_1.default.schedule('0 6 * * *', async () => {
        console.log('[jobs] Running role discovery (daily 06:00)');
        await (0, roleDiscovery_1.runRoleDiscovery)();
    }, { timezone: 'Europe/Berlin' });
    // ─── Inbox Sync: every 3 minutes ─────────────────────────────────────────
    node_cron_1.default.schedule('*/3 * * * *', async () => {
        await (0, inboxSync_1.runInboxSync)();
    });
    // ─── Campaign Sender: every 1 minute ──────────────────────────────────────
    node_cron_1.default.schedule('*/1 * * * *', async () => {
        if (jobsRunning)
            return; // prevent overlap
        jobsRunning = true;
        try {
            await (0, campaignSender_1.runCampaignSender)();
        }
        finally {
            jobsRunning = false;
        }
    });
    console.log('✅ Cron jobs scheduled:');
    console.log('   • Role discovery    → daily at 06:00 Europe/Berlin');
    console.log('   • Inbox sync        → every 3 minutes');
    console.log('   • Campaign sender   → every 1 minute');
}
/** Manually trigger role discovery (useful for first-run / testing) */
async function triggerRoleDiscovery() {
    return (0, roleDiscovery_1.runRoleDiscovery)();
}
//# sourceMappingURL=index.js.map
import cron from 'node-cron';
import { runRoleDiscovery } from './roleDiscovery';
import { runInboxSync } from './inboxSync';
import { runCampaignSender } from './campaignSender';

let jobsRunning = false;

export function startJobs(): void {
    // ─── Role Discovery: every day at 06:00 ─────────────────────────────────
    cron.schedule('0 6 * * *', async () => {
        console.log('[jobs] Running role discovery (daily 06:00)');
        await runRoleDiscovery();
    }, { timezone: 'Europe/Berlin' });

    // ─── Inbox Sync: every 3 minutes ─────────────────────────────────────────
    cron.schedule('*/3 * * * *', async () => {
        await runInboxSync();
    });

    // ─── Campaign Sender: every 1 minute ──────────────────────────────────────
    cron.schedule('*/1 * * * *', async () => {
        if (jobsRunning) return; // prevent overlap
        jobsRunning = true;
        try {
            await runCampaignSender();
        } finally {
            jobsRunning = false;
        }
    });

    console.log('✅ Cron jobs scheduled:');
    console.log('   • Role discovery    → daily at 06:00 Europe/Berlin');
    console.log('   • Inbox sync        → every 3 minutes');
    console.log('   • Campaign sender   → every 1 minute');
}

/** Manually trigger role discovery (useful for first-run / testing) */
export async function triggerRoleDiscovery(): Promise<void> {
    return runRoleDiscovery();
}

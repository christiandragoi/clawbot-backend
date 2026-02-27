import { pollInbox } from '../lib/imap';

export async function runInboxSync(): Promise<void> {
    try {
        const count = await pollInbox();
        if (count > 0) {
            console.log(`[inboxSync] Processed ${count} new messages`);
        }
    } catch (err: any) {
        console.error('[inboxSync] Error:', err.message);
    }
}

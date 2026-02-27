// src/index.ts
import { pollInbox } from './lib/imap';

console.log('[app] Starting IMAP poller...');

// Run once immediately
pollInbox().catch(console.error);

// Then run every 30 seconds
setInterval(async () => {
  try {
    const count = await pollInbox();
    if (count > 0) {
      console.log(`[app] Processed ${count} new message(s)`);
    }
  } catch (err) {
    console.error('[app] Polling error:', err);
  }
}, 30_000);
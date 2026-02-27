import { query } from '../db/client';
import { scrapeCareerPage, scoreRole, detectRegion } from '../lib/crawl';
import { searchJobs } from '../lib/serp';
import { ingestRole } from '../lib/dedup';
import type { Source } from '../types';

/** Run full role discovery: career pages + SERP queries */
export async function runRoleDiscovery(): Promise<void> {
    console.log('[roleDiscovery] Starting job...');
    const started = Date.now();
    let inserted = 0;
    let updated = 0;
    let errors = 0;

    // Load active sources
    const sources = await query<Source>(
        `SELECT * FROM sources WHERE is_active = TRUE ORDER BY last_scraped_at ASC NULLS FIRST`
    );

    console.log(`[roleDiscovery] Processing ${sources.length} sources`);

    for (const source of sources) {
        try {
            let roles: Awaited<ReturnType<typeof scrapeCareerPage>> = [];

            if (source.type === 'serp') {
                // SERP source: url is like "serp://query"
                const q = decodeURIComponent(source.url.replace('serp://', ''));
                roles = await searchJobs(q, source.region || 'DE');
            } else {
                // Career page / job board: HTTP scrape
                roles = await scrapeCareerPage(source.url);
            }

            // Filter by rail keywords if source has keyword restrictions
            const filteredRoles = source.keywords?.length
                ? roles.filter((r) => {
                    const text = r.title.toLowerCase();
                    return source.keywords.some((k) => text.includes(k.toLowerCase()));
                })
                : roles;

            // Ingest each role
            for (const raw of filteredRoles) {
                // Override region from source if set
                if (source.region) raw.location = raw.location || source.region;
                const result = await ingestRole(raw, source.id, source.type);
                if (result.inserted) inserted++;
                else updated++;
            }

            // Mark source as scraped
            await query(
                'UPDATE sources SET last_scraped_at = NOW() WHERE id = $1',
                [source.id]
            );

            console.log(`[roleDiscovery] ${source.name}: ${filteredRoles.length} roles (${roles.length} raw)`);
        } catch (err: any) {
            errors++;
            console.error(`[roleDiscovery] Error on source ${source.name}: ${err.message}`);
        }
    }

    const elapsed = ((Date.now() - started) / 1000).toFixed(1);
    console.log(`[roleDiscovery] Done: ${inserted} new, ${updated} refreshed, ${errors} errors in ${elapsed}s`);

    // Log to activity log
    await query(
        `INSERT INTO activity_log (entity_type, action, detail)
     VALUES ('system', 'role_discovery_run', $1)`,
        [JSON.stringify({ inserted, updated, errors, sources: sources.length })]
    ).catch(() => { }); // non-critical
}

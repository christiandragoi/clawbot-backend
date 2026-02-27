"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ingestRole = ingestRole;
const client_1 = require("../db/client");
const crawl_1 = require("./crawl");
/** Normalize a raw role and insert/skip into the DB (dedup by unique index) */
async function ingestRole(raw, sourceId, sourceType = 'career_page') {
    const score = (0, crawl_1.scoreRole)(raw.title, raw.location || '');
    const region = (0, crawl_1.detectRegion)(raw.location || '');
    try {
        const existing = await (0, client_1.queryOne)(`SELECT id FROM roles
       WHERE lower(title) = lower($1)
         AND lower(company_name) = lower($2)
         AND lower(COALESCE(location,'')) = lower(COALESCE($3,''))`, [raw.title, raw.company_name, raw.location || '']);
        if (existing) {
            // Update last_seen_at to keep it fresh
            await (0, client_1.query)('UPDATE roles SET last_seen_at = NOW(), is_active = TRUE WHERE id = $1', [existing.id]);
            return { inserted: false, id: existing.id };
        }
        const row = await (0, client_1.queryOne)(`INSERT INTO roles
         (source_id, company_name, company_domain, title, location, region,
          employment_type, posted_at, apply_url, source_url, source_type,
          external_id, tags, score)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING id`, [
            sourceId,
            raw.company_name,
            raw.company_domain || null,
            raw.title,
            raw.location || null,
            region,
            raw.employment_type || null,
            raw.posted_at || null,
            raw.apply_url || null,
            raw.source_url,
            sourceType,
            raw.external_id || null,
            raw.tags || [],
            score,
        ]);
        return { inserted: true, id: row?.id };
    }
    catch (err) {
        // Unique constraint violation — dedup caught at DB level
        if (err.code === '23505')
            return { inserted: false };
        throw err;
    }
}
//# sourceMappingURL=dedup.js.map
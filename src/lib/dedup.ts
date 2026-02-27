import { query, queryOne } from '../db/client';
import type { RawRoleData } from '../types';
import { scoreRole, detectRegion } from './crawl';

/** Normalize a raw role and insert/skip into the DB (dedup by unique index) */
export async function ingestRole(
    raw: RawRoleData,
    sourceId: string | null,
    sourceType: string = 'career_page'
): Promise<{ inserted: boolean; id?: string }> {
    const score = scoreRole(raw.title, raw.location || '');
    const region = detectRegion(raw.location || '');

    try {
        const existing = await queryOne<{ id: string }>(
            `SELECT id FROM roles
       WHERE lower(title) = lower($1)
         AND lower(company_name) = lower($2)
         AND lower(COALESCE(location,'')) = lower(COALESCE($3,''))`,
            [raw.title, raw.company_name, raw.location || '']
        );

        if (existing) {
            // Update last_seen_at to keep it fresh
            await query(
                'UPDATE roles SET last_seen_at = NOW(), is_active = TRUE WHERE id = $1',
                [existing.id]
            );
            return { inserted: false, id: existing.id };
        }

        const row = await queryOne<{ id: string }>(
            `INSERT INTO roles
         (source_id, company_name, company_domain, title, location, region,
          employment_type, posted_at, apply_url, source_url, source_type,
          external_id, tags, score)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING id`,
            [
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
            ]
        );

        return { inserted: true, id: row?.id };
    } catch (err: any) {
        // Unique constraint violation — dedup caught at DB level
        if (err.code === '23505') return { inserted: false };
        throw err;
    }
}

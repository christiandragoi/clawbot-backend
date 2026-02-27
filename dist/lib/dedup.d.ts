import type { RawRoleData } from '../types';
/** Normalize a raw role and insert/skip into the DB (dedup by unique index) */
export declare function ingestRole(raw: RawRoleData, sourceId: string | null, sourceType?: string): Promise<{
    inserted: boolean;
    id?: string;
}>;
//# sourceMappingURL=dedup.d.ts.map
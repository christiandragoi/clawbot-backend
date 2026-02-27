import { Pool } from 'pg';
export declare const pool: Pool;
/** Convenience wrapper */
export declare function query<T = any>(sql: string, values?: any[]): Promise<T[]>;
/** Single row or undefined */
export declare function queryOne<T = any>(sql: string, values?: any[]): Promise<T | undefined>;
//# sourceMappingURL=client.d.ts.map
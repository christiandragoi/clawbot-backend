import { Pool } from 'pg';
import * as dotenv from 'dotenv';

dotenv.config();

if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL environment variable is required');
}

export const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
    console.error('Unexpected error on idle DB client', err);
});

/** Convenience wrapper */
export async function query<T = any>(
    sql: string,
    values?: any[]
): Promise<T[]> {
    const client = await pool.connect();
    try {
        const result = await client.query(sql, values);
        return result.rows as T[];
    } finally {
        client.release();
    }
}

/** Single row or undefined */
export async function queryOne<T = any>(
    sql: string,
    values?: any[]
): Promise<T | undefined> {
    const rows = await query<T>(sql, values);
    return rows[0];
}

import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';
import { pool } from './client';

dotenv.config();

async function migrate() {
    const schemaPath = path.join(__dirname, 'schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf-8');
    console.log('🗄️  Running database migration...');
    const client = await pool.connect();
    try {
        await client.query(sql);
        console.log('✅ Migration complete.');
    } catch (err) {
        console.error('❌ Migration failed:', err);
        process.exit(1);
    } finally {
        client.release();
        await pool.end();
    }
}

migrate();

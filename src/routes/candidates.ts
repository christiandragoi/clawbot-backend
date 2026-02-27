import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { query, queryOne } from '../db/client';
import type { Candidate } from '../types';
import { parse } from 'csv-parse/sync';

const CandidateSchema = z.object({
    name: z.string().min(1),
    title: z.string().nullable().optional(),
    location: z.string().nullable().optional(),
    skills: z.array(z.string()).default([]),
    linkedin_url: z.string().url().nullable().optional(),
    email: z.string().email().nullable().optional(),
    notes: z.string().nullable().optional(),
    stage: z.enum(['sourced', 'contacted', 'replied', 'qualified', 'submitted', 'interview', 'placed']).default('sourced'),
});

const StageUpdateSchema = z.object({
    stage: z.enum(['sourced', 'contacted', 'replied', 'qualified', 'submitted', 'interview', 'placed']),
});

export async function candidatesRouter(app: FastifyInstance) {
    // GET /api/candidates
    app.get('/', async (req, reply) => {
        const { stage } = req.query as any;
        const params: any[] = [];
        let where = 'WHERE 1=1';
        if (stage) { params.push(stage); where += ` AND stage = $${params.length}`; }

        const candidates = await query<Candidate>(
            `SELECT * FROM candidates ${where} ORDER BY updated_at DESC`,
            params
        );
        return reply.send(candidates);
    });

    // GET /api/candidates/:id
    app.get('/:id', async (req, reply) => {
        const { id } = req.params as any;
        const candidate = await queryOne<Candidate>('SELECT * FROM candidates WHERE id = $1', [id]);
        if (!candidate) return reply.code(404).send({ error: 'Not found' });
        const activity = await query(
            'SELECT * FROM activity_log WHERE entity_type = $1 AND entity_id = $2 ORDER BY created_at DESC LIMIT 30',
            ['candidate', id]
        );
        return reply.send({ ...candidate, activity });
    });

    // POST /api/candidates
    app.post('/', async (req, reply) => {
        const body = CandidateSchema.parse(req.body);
        const c = await queryOne<Candidate>(
            `INSERT INTO candidates (name, title, location, skills, linkedin_url, email, notes, stage)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
            [body.name, body.title, body.location, body.skills, body.linkedin_url, body.email, body.notes, body.stage]
        );
        return reply.code(201).send(c);
    });

    // PUT /api/candidates/:id
    app.put('/:id', async (req, reply) => {
        const { id } = req.params as any;
        const body = CandidateSchema.partial().parse(req.body);

        const sets: string[] = [];
        const vals: any[] = [];
        Object.entries(body).forEach(([k, v]) => { vals.push(v); sets.push(`${k} = $${vals.length}`); });
        if (!sets.length) return reply.code(400).send({ error: 'Nothing to update' });
        sets.push('updated_at = NOW()');
        vals.push(id);

        const c = await queryOne<Candidate>(
            `UPDATE candidates SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING *`,
            vals
        );
        if (!c) return reply.code(404).send({ error: 'Not found' });

        if (body.stage) {
            await query(`INSERT INTO activity_log (entity_type, entity_id, action, detail) VALUES ('candidate', $1, 'stage_change', $2)`, [id, body.stage]);
        }
        return reply.send(c);
    });

    // DELETE /api/candidates/:id
    app.delete('/:id', async (req, reply) => {
        const { id } = req.params as any;
        await query('DELETE FROM candidates WHERE id = $1', [id]);
        return reply.code(204).send();
    });

    // POST /api/candidates/import — paste or CSV import
    // Body: { text: "Name | Title | Company | Location | LinkedIn\n..." }
    //    OR: { csv: "<csv string>" }
    app.post('/import', async (req, reply) => {
        const { text, csv } = req.body as any;
        const imported: Candidate[] = [];

        const parseRow = (cols: string[]) => {
            const [name, title, , location, linkedin_url] = cols.map((c) => c.trim());
            if (!name) return null;
            return { name, title: title || null, location: location || null, linkedin_url: linkedin_url || null };
        };

        const rows: (Partial<Candidate> | null)[] = [];

        if (text) {
            const lines = (text as string).split('\n').filter(Boolean);
            for (const line of lines) {
                rows.push(parseRow(line.split('|')));
            }
        } else if (csv) {
            const records = parse(csv, { skip_empty_lines: true, trim: true }) as string[][];
            for (const cols of records) rows.push(parseRow(cols));
        } else {
            return reply.code(400).send({ error: 'Provide text or csv' });
        }

        for (const row of rows) {
            if (!row?.name) continue;
            const c = await queryOne<Candidate>(
                `INSERT INTO candidates (name, title, location, linkedin_url, stage)
         VALUES ($1,$2,$3,$4,'sourced') RETURNING *`,
                [row.name, row.title, row.location, row.linkedin_url]
            );
            if (c) imported.push(c);
        }

        return reply.code(201).send({ imported: imported.length, candidates: imported });
    });
}

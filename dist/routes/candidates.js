"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.candidatesRouter = candidatesRouter;
const zod_1 = require("zod");
const client_1 = require("../db/client");
const sync_1 = require("csv-parse/sync");
const CandidateSchema = zod_1.z.object({
    name: zod_1.z.string().min(1),
    title: zod_1.z.string().nullable().optional(),
    location: zod_1.z.string().nullable().optional(),
    skills: zod_1.z.array(zod_1.z.string()).default([]),
    linkedin_url: zod_1.z.string().url().nullable().optional(),
    email: zod_1.z.string().email().nullable().optional(),
    notes: zod_1.z.string().nullable().optional(),
    stage: zod_1.z.enum(['sourced', 'contacted', 'replied', 'qualified', 'submitted', 'interview', 'placed']).default('sourced'),
});
const StageUpdateSchema = zod_1.z.object({
    stage: zod_1.z.enum(['sourced', 'contacted', 'replied', 'qualified', 'submitted', 'interview', 'placed']),
});
async function candidatesRouter(app) {
    // GET /api/candidates
    app.get('/', async (req, reply) => {
        const { stage } = req.query;
        const params = [];
        let where = 'WHERE 1=1';
        if (stage) {
            params.push(stage);
            where += ` AND stage = $${params.length}`;
        }
        const candidates = await (0, client_1.query)(`SELECT * FROM candidates ${where} ORDER BY updated_at DESC`, params);
        return reply.send(candidates);
    });
    // GET /api/candidates/:id
    app.get('/:id', async (req, reply) => {
        const { id } = req.params;
        const candidate = await (0, client_1.queryOne)('SELECT * FROM candidates WHERE id = $1', [id]);
        if (!candidate)
            return reply.code(404).send({ error: 'Not found' });
        const activity = await (0, client_1.query)('SELECT * FROM activity_log WHERE entity_type = $1 AND entity_id = $2 ORDER BY created_at DESC LIMIT 30', ['candidate', id]);
        return reply.send({ ...candidate, activity });
    });
    // POST /api/candidates
    app.post('/', async (req, reply) => {
        const body = CandidateSchema.parse(req.body);
        const c = await (0, client_1.queryOne)(`INSERT INTO candidates (name, title, location, skills, linkedin_url, email, notes, stage)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`, [body.name, body.title, body.location, body.skills, body.linkedin_url, body.email, body.notes, body.stage]);
        return reply.code(201).send(c);
    });
    // PUT /api/candidates/:id
    app.put('/:id', async (req, reply) => {
        const { id } = req.params;
        const body = CandidateSchema.partial().parse(req.body);
        const sets = [];
        const vals = [];
        Object.entries(body).forEach(([k, v]) => { vals.push(v); sets.push(`${k} = $${vals.length}`); });
        if (!sets.length)
            return reply.code(400).send({ error: 'Nothing to update' });
        sets.push('updated_at = NOW()');
        vals.push(id);
        const c = await (0, client_1.queryOne)(`UPDATE candidates SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING *`, vals);
        if (!c)
            return reply.code(404).send({ error: 'Not found' });
        if (body.stage) {
            await (0, client_1.query)(`INSERT INTO activity_log (entity_type, entity_id, action, detail) VALUES ('candidate', $1, 'stage_change', $2)`, [id, body.stage]);
        }
        return reply.send(c);
    });
    // DELETE /api/candidates/:id
    app.delete('/:id', async (req, reply) => {
        const { id } = req.params;
        await (0, client_1.query)('DELETE FROM candidates WHERE id = $1', [id]);
        return reply.code(204).send();
    });
    // POST /api/candidates/import — paste or CSV import
    // Body: { text: "Name | Title | Company | Location | LinkedIn\n..." }
    //    OR: { csv: "<csv string>" }
    app.post('/import', async (req, reply) => {
        const { text, csv } = req.body;
        const imported = [];
        const parseRow = (cols) => {
            const [name, title, , location, linkedin_url] = cols.map((c) => c.trim());
            if (!name)
                return null;
            return { name, title: title || null, location: location || null, linkedin_url: linkedin_url || null };
        };
        const rows = [];
        if (text) {
            const lines = text.split('\n').filter(Boolean);
            for (const line of lines) {
                rows.push(parseRow(line.split('|')));
            }
        }
        else if (csv) {
            const records = (0, sync_1.parse)(csv, { skip_empty_lines: true, trim: true });
            for (const cols of records)
                rows.push(parseRow(cols));
        }
        else {
            return reply.code(400).send({ error: 'Provide text or csv' });
        }
        for (const row of rows) {
            if (!row?.name)
                continue;
            const c = await (0, client_1.queryOne)(`INSERT INTO candidates (name, title, location, linkedin_url, stage)
         VALUES ($1,$2,$3,$4,'sourced') RETURNING *`, [row.name, row.title, row.location, row.linkedin_url]);
            if (c)
                imported.push(c);
        }
        return reply.code(201).send({ imported: imported.length, candidates: imported });
    });
}
//# sourceMappingURL=candidates.js.map
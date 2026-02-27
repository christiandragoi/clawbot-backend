"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sourcesRouter = sourcesRouter;
const zod_1 = require("zod");
const client_1 = require("../db/client");
const SourceSchema = zod_1.z.object({
    name: zod_1.z.string().min(1),
    url: zod_1.z.string().url(),
    type: zod_1.z.enum(['career_page', 'job_board', 'serp', 'rss']).default('career_page'),
    region: zod_1.z.string().nullable().optional(),
    keywords: zod_1.z.array(zod_1.z.string()).default([]),
    is_active: zod_1.z.boolean().default(true),
});
async function sourcesRouter(app) {
    // GET /api/sources
    app.get('/', async (_req, reply) => {
        const sources = await (0, client_1.query)('SELECT * FROM sources ORDER BY created_at DESC');
        return reply.send(sources);
    });
    // POST /api/sources
    app.post('/', async (req, reply) => {
        const body = SourceSchema.parse(req.body);
        const source = await (0, client_1.queryOne)(`INSERT INTO sources (name, url, type, region, keywords, is_active)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (url) DO UPDATE SET name = EXCLUDED.name, is_active = EXCLUDED.is_active
       RETURNING *`, [body.name, body.url, body.type, body.region ?? null, body.keywords, body.is_active]);
        return reply.code(201).send(source);
    });
    // PUT /api/sources/:id
    app.put('/:id', async (req, reply) => {
        const { id } = req.params;
        const body = SourceSchema.partial().parse(req.body);
        const sets = [];
        const vals = [];
        Object.entries(body).forEach(([k, v]) => {
            vals.push(v);
            sets.push(`${k} = $${vals.length}`);
        });
        if (!sets.length)
            return reply.code(400).send({ error: 'Nothing to update' });
        vals.push(id);
        const source = await (0, client_1.queryOne)(`UPDATE sources SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING *`, vals);
        if (!source)
            return reply.code(404).send({ error: 'Not found' });
        return reply.send(source);
    });
    // DELETE /api/sources/:id
    app.delete('/:id', async (req, reply) => {
        const { id } = req.params;
        await (0, client_1.query)('DELETE FROM sources WHERE id = $1', [id]);
        return reply.code(204).send();
    });
    // POST /api/sources/seed — seeds the default rail company sources
    app.post('/seed', async (_req, reply) => {
        const seeds = [
            { name: 'Siemens Mobility Careers', url: 'https://www.siemens.com/global/en/company/jobs.html', type: 'career_page', region: 'BY' },
            { name: 'Alstom Careers', url: 'https://www.alstom.com/careers', type: 'career_page', region: 'BY' },
            { name: 'Stadler Rail Jobs', url: 'https://www.stadlerrail.com/de/karriere/', type: 'career_page', region: 'BY' },
            { name: 'Deutsche Bahn Stellenangebote', url: 'https://karriere.deutschebahn.com/karriere-de', type: 'career_page', region: 'BY' },
            { name: 'Knorr-Bremse Karriere', url: 'https://www.knorr-bremse.com/de/career/', type: 'career_page', region: 'BY' },
            { name: 'Voith Karriere', url: 'https://www.voith.com/de/karriere/', type: 'career_page', region: 'BW' },
            { name: 'Bosch Mobility Jobs', url: 'https://www.bosch.de/karriere/', type: 'career_page', region: 'BW' },
            { name: 'CAF Rail Careers', url: 'https://www.caf.net/en/careers/', type: 'career_page', region: null },
            { name: 'Hitachi Rail Careers', url: 'https://www.hitachirail.com/careers', type: 'career_page', region: null },
            { name: 'TÜV SÜD Karriere', url: 'https://www.tuvsud.com/de-de/karriere', type: 'career_page', region: 'BY' },
            { name: 'SERP: Lokomotive Instandhaltung Bayern', url: 'serp://Lokomotive+Instandhaltung+München+Job', type: 'serp', region: 'BY' },
            { name: 'SERP: Mechatroniker Lokomotive Bayern', url: 'serp://Mechatroniker+Lokomotive+Bayern+Stelle', type: 'serp', region: 'BY' },
            { name: 'SERP: Schlosser Schienenfahrzeuge BW', url: 'serp://Schlosser+Schienenfahrzeuge+Baden-Württemberg', type: 'serp', region: 'BW' },
            { name: 'SERP: Triebfahrzeugführer Bayern', url: 'serp://Triebfahrzeugführer+Bayern+Stelle', type: 'serp', region: 'BY' },
            { name: 'SERP: Fahrzeugtechnik Schienenfahrzeuge', url: 'serp://Fahrzeugtechnik+Schienenfahrzeuge+Bayern', type: 'serp', region: 'BY' },
        ];
        const inserted = [];
        for (const s of seeds) {
            const row = await (0, client_1.queryOne)(`INSERT INTO sources (name, url, type, region, keywords, is_active)
         VALUES ($1, $2, $3, $4, $5, true)
         ON CONFLICT (url) DO NOTHING
         RETURNING *`, [s.name, s.url, s.type, s.region, []]);
            if (row)
                inserted.push(row);
        }
        return reply.send({ seeded: inserted.length, sources: inserted });
    });
}
//# sourceMappingURL=sources.js.map
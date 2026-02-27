"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.rolesRouter = rolesRouter;
const zod_1 = require("zod");
const client_1 = require("../db/client");
const RoleUpdateSchema = zod_1.z.object({
    is_active: zod_1.z.boolean().optional(),
    tags: zod_1.z.array(zod_1.z.string()).optional(),
    score: zod_1.z.number().min(0).max(100).optional(),
});
async function rolesRouter(app) {
    // GET /api/roles — list with filtering
    app.get('/', async (req, reply) => {
        const { region, date, min_score, limit = '100', offset = '0' } = req.query;
        let where = 'WHERE r.is_active = TRUE';
        const params = [];
        if (region && region !== 'ALL') {
            params.push(region);
            where += ` AND r.region = $${params.length}`;
        }
        if (date === 'today') {
            where += ` AND r.first_seen_at >= NOW() - INTERVAL '1 day'`;
        }
        else if (date === '7d') {
            where += ` AND r.first_seen_at >= NOW() - INTERVAL '7 days'`;
        }
        if (min_score) {
            params.push(parseInt(min_score));
            where += ` AND r.score >= $${params.length}`;
        }
        params.push(parseInt(limit));
        params.push(parseInt(offset));
        const roles = await (0, client_1.query)(`SELECT r.*, s.name as source_name
       FROM roles r
       LEFT JOIN sources s ON s.id = r.source_id
       ${where}
       ORDER BY r.first_seen_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
        // Stats
        const stats = await (0, client_1.queryOne)(`SELECT
         COUNT(*) FILTER (WHERE first_seen_at >= NOW() - INTERVAL '1 day') as new_today,
         COUNT(*) FILTER (WHERE first_seen_at >= NOW() - INTERVAL '7 days') as new_7d,
         COUNT(*) as total
       FROM roles WHERE is_active = TRUE`);
        return reply.send({ roles, stats });
    });
    // GET /api/roles/:id
    app.get('/:id', async (req, reply) => {
        const { id } = req.params;
        const role = await (0, client_1.queryOne)('SELECT * FROM roles WHERE id = $1', [id]);
        if (!role)
            return reply.code(404).send({ error: 'Not found' });
        return reply.send(role);
    });
    // PUT /api/roles/:id
    app.put('/:id', async (req, reply) => {
        const { id } = req.params;
        const body = RoleUpdateSchema.parse(req.body);
        const sets = [];
        const vals = [];
        Object.entries(body).forEach(([k, v]) => {
            vals.push(v);
            sets.push(`${k} = $${vals.length}`);
        });
        if (sets.length === 0)
            return reply.code(400).send({ error: 'Nothing to update' });
        vals.push(id);
        const role = await (0, client_1.queryOne)(`UPDATE roles SET ${sets.join(', ')}, last_seen_at = NOW() WHERE id = $${vals.length} RETURNING *`, vals);
        return reply.send(role);
    });
    // POST /api/roles/:id/convert-to-client
    app.post('/:id/convert-to-client', async (req, reply) => {
        const { id } = req.params;
        const role = await (0, client_1.queryOne)('SELECT * FROM roles WHERE id = $1', [id]);
        if (!role)
            return reply.code(404).send({ error: 'Not found' });
        // Create company from role
        const company = await (0, client_1.queryOne)(`INSERT INTO companies (name, domain, industry, region, tags, notes, stage)
       VALUES ($1, $2, $3, $4, $5, $6, 'target')
       ON CONFLICT DO NOTHING
       RETURNING *`, [
            role.company_name,
            role.company_domain,
            'Rail / Locomotive',
            role.region,
            role.tags,
            `Discovered via role: ${role.title} — ${role.source_url}`,
        ]);
        // Activity log
        await (0, client_1.query)(`INSERT INTO activity_log (entity_type, entity_id, action, detail)
       VALUES ('company', $1, 'created_from_role', $2)`, [company?.id, role.title]);
        return reply.send({ company });
    });
    // POST /api/roles/:id/convert-to-talent
    app.post('/:id/convert-to-talent', async (req, reply) => {
        const { id } = req.params;
        const role = await (0, client_1.queryOne)('SELECT * FROM roles WHERE id = $1', [id]);
        if (!role)
            return reply.code(404).send({ error: 'Not found' });
        // Create a "talent search note" — placeholder candidate
        const candidate = await (0, client_1.queryOne)(`INSERT INTO candidates (name, title, location, skills, notes, stage)
       VALUES ($1, $2, $3, $4, $5, 'sourced')
       RETURNING *`, [
            `[Search] ${role.title}`,
            role.title,
            role.location,
            role.tags,
            `Prompted by role at ${role.company_name}: ${role.apply_url}`,
        ]);
        return reply.send({ candidate });
    });
}
//# sourceMappingURL=roles.js.map
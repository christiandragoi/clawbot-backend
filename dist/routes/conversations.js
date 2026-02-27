"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.conversationsRouter = conversationsRouter;
const zod_1 = require("zod");
const client_1 = require("../db/client");
async function conversationsRouter(app) {
    // GET /api/conversations — inbox thread list
    app.get('/', async (req, reply) => {
        const { status, limit = '50', offset = '0' } = req.query;
        const params = [];
        let where = 'WHERE 1=1';
        if (status) {
            params.push(status);
            where += ` AND c.status = $${params.length}`;
        }
        params.push(parseInt(limit));
        params.push(parseInt(offset));
        const threads = await (0, client_1.query)(`SELECT c.*,
         (SELECT body_text FROM messages WHERE conversation_id = c.id ORDER BY received_at DESC LIMIT 1) as last_body,
         (SELECT from_addr FROM messages WHERE conversation_id = c.id ORDER BY received_at DESC LIMIT 1) as last_from,
         (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id) as message_count
       FROM conversations c
       ${where}
       ORDER BY c.last_message_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
        return reply.send(threads);
    });
    // GET /api/conversations/:id — full thread
    app.get('/:id', async (req, reply) => {
        const { id } = req.params;
        const conv = await (0, client_1.queryOne)('SELECT * FROM conversations WHERE id = $1', [id]);
        if (!conv)
            return reply.code(404).send({ error: 'Not found' });
        const messages = await (0, client_1.query)('SELECT * FROM messages WHERE conversation_id = $1 ORDER BY received_at ASC', [id]);
        return reply.send({ ...conv, messages });
    });
    // PUT /api/conversations/:id — mark done, link to entity
    app.put('/:id', async (req, reply) => {
        const { id } = req.params;
        const body = zod_1.z.object({
            status: zod_1.z.enum(['open', 'done']).optional(),
            target_type: zod_1.z.enum(['company', 'candidate']).nullable().optional(),
            target_id: zod_1.z.string().uuid().nullable().optional(),
        }).parse(req.body);
        const sets = [];
        const vals = [];
        Object.entries(body).forEach(([k, v]) => { vals.push(v); sets.push(`${k} = $${vals.length}`); });
        if (!sets.length)
            return reply.code(400).send({ error: 'Nothing to update' });
        vals.push(id);
        const conv = await (0, client_1.queryOne)(`UPDATE conversations SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING *`, vals);
        if (!conv)
            return reply.code(404).send({ error: 'Not found' });
        return reply.send(conv);
    });
    // GET /api/conversations/stats
    app.get('/stats', async (_req, reply) => {
        const stats = await (0, client_1.queryOne)(`SELECT
         COUNT(*) as total,
         COUNT(*) FILTER (WHERE status = 'open') as open,
         COUNT(*) FILTER (WHERE last_message_at >= NOW() - INTERVAL '24 hours') as new_today
       FROM conversations`);
        return reply.send(stats);
    });
}
//# sourceMappingURL=conversations.js.map
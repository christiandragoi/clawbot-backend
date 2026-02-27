"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.campaignsRouter = campaignsRouter;
const zod_1 = require("zod");
const client_1 = require("../db/client");
const CampaignSchema = zod_1.z.object({
    name: zod_1.z.string().min(1),
    type: zod_1.z.enum(['client', 'candidate']),
    max_per_day: zod_1.z.number().int().min(1).max(200).default(30),
    steps: zod_1.z.array(zod_1.z.object({
        step_order: zod_1.z.number().int().min(0),
        subject_tpl: zod_1.z.string().min(1),
        body_tpl: zod_1.z.string().min(1),
        delay_days: zod_1.z.number().int().min(0).default(0),
    })).min(1),
});
const EnrollSchema = zod_1.z.object({
    targets: zod_1.z.array(zod_1.z.object({
        target_type: zod_1.z.enum(['company', 'candidate']),
        target_id: zod_1.z.string().uuid(),
    })).min(1),
});
async function campaignsRouter(app) {
    // GET /api/campaigns
    app.get('/', async (_req, reply) => {
        const campaigns = await (0, client_1.query)(`SELECT c.*,
         COUNT(DISTINCT e.id) FILTER (WHERE e.status != 'stopped')        as enrolled,
         COUNT(DISTINCT e.id) FILTER (WHERE e.status = 'replied')         as replied,
         COUNT(DISTINCT m.id) FILTER (WHERE m.direction = 'outbound')     as sent
       FROM campaigns c
       LEFT JOIN campaign_enrollments e ON e.campaign_id = c.id
       LEFT JOIN conversations cv ON cv.target_id = e.target_id
       LEFT JOIN messages m ON m.conversation_id = cv.id
       GROUP BY c.id
       ORDER BY c.created_at DESC`);
        return reply.send(campaigns);
    });
    // GET /api/campaigns/:id with steps + enrollments
    app.get('/:id', async (req, reply) => {
        const { id } = req.params;
        const campaign = await (0, client_1.queryOne)('SELECT * FROM campaigns WHERE id = $1', [id]);
        if (!campaign)
            return reply.code(404).send({ error: 'Not found' });
        const steps = await (0, client_1.query)('SELECT * FROM campaign_steps WHERE campaign_id = $1 ORDER BY step_order', [id]);
        const enrollments = await (0, client_1.query)('SELECT * FROM campaign_enrollments WHERE campaign_id = $1 ORDER BY enrolled_at DESC LIMIT 100', [id]);
        return reply.send({ ...campaign, steps, enrollments });
    });
    // POST /api/campaigns — create campaign with steps
    app.post('/', async (req, reply) => {
        const body = CampaignSchema.parse(req.body);
        const campaign = await (0, client_1.queryOne)(`INSERT INTO campaigns (name, type, status, max_per_day)
       VALUES ($1,$2,'active',$3) RETURNING *`, [body.name, body.type, body.max_per_day]);
        if (!campaign)
            return reply.code(500).send({ error: 'Failed to create campaign' });
        for (const step of body.steps) {
            await (0, client_1.query)(`INSERT INTO campaign_steps (campaign_id, step_order, subject_tpl, body_tpl, delay_days)
         VALUES ($1,$2,$3,$4,$5)`, [campaign.id, step.step_order, step.subject_tpl, step.body_tpl, step.delay_days]);
        }
        const steps = await (0, client_1.query)('SELECT * FROM campaign_steps WHERE campaign_id = $1 ORDER BY step_order', [campaign.id]);
        return reply.code(201).send({ ...campaign, steps });
    });
    // PUT /api/campaigns/:id/status
    app.put('/:id/status', async (req, reply) => {
        const { id } = req.params;
        const { status } = zod_1.z.object({ status: zod_1.z.enum(['active', 'paused', 'ended']) }).parse(req.body);
        const campaign = await (0, client_1.queryOne)(`UPDATE campaigns SET status = $1 WHERE id = $2 RETURNING *`, [status, id]);
        if (!campaign)
            return reply.code(404).send({ error: 'Not found' });
        return reply.send(campaign);
    });
    // POST /api/campaigns/:id/enroll — enroll targets
    app.post('/:id/enroll', async (req, reply) => {
        const { id } = req.params;
        const { targets } = EnrollSchema.parse(req.body);
        // Check campaign exists and has steps
        const steps = await (0, client_1.query)('SELECT * FROM campaign_steps WHERE campaign_id = $1 ORDER BY step_order', [id]);
        if (!steps.length)
            return reply.code(400).send({ error: 'Campaign has no steps' });
        const enrolled = [];
        for (const t of targets) {
            // Skip already active enrollment
            const existing = await (0, client_1.queryOne)(`SELECT id FROM campaign_enrollments WHERE campaign_id = $1 AND target_id = $2 AND status = 'active'`, [id, t.target_id]);
            if (existing)
                continue;
            const e = await (0, client_1.queryOne)(`INSERT INTO campaign_enrollments (campaign_id, target_type, target_id, current_step, status, next_send_at)
         VALUES ($1,$2,$3,0,'active', NOW()) RETURNING *`, [id, t.target_type, t.target_id]);
            if (e)
                enrolled.push(e);
        }
        return reply.code(201).send({ enrolled: enrolled.length, enrollments: enrolled });
    });
    // DELETE /api/campaigns/:id
    app.delete('/:id', async (req, reply) => {
        const { id } = req.params;
        await (0, client_1.query)('DELETE FROM campaigns WHERE id = $1', [id]);
        return reply.code(204).send();
    });
}
//# sourceMappingURL=campaigns.js.map
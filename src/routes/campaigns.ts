import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { query, queryOne } from '../db/client';
import type { Campaign, CampaignStep, CampaignEnrollment } from '../types';

const CampaignSchema = z.object({
    name: z.string().min(1),
    type: z.enum(['client', 'candidate']),
    max_per_day: z.number().int().min(1).max(200).default(30),
    steps: z.array(z.object({
        step_order: z.number().int().min(0),
        subject_tpl: z.string().min(1),
        body_tpl: z.string().min(1),
        delay_days: z.number().int().min(0).default(0),
    })).min(1),
});

const EnrollSchema = z.object({
    targets: z.array(z.object({
        target_type: z.enum(['company', 'candidate']),
        target_id: z.string().uuid(),
    })).min(1),
});

export async function campaignsRouter(app: FastifyInstance) {
    // GET /api/campaigns
    app.get('/', async (_req, reply) => {
        const campaigns = await query<Campaign & { enrolled: number; replied: number; sent: number }>(
            `SELECT c.*,
         COUNT(DISTINCT e.id) FILTER (WHERE e.status != 'stopped')        as enrolled,
         COUNT(DISTINCT e.id) FILTER (WHERE e.status = 'replied')         as replied,
         COUNT(DISTINCT m.id) FILTER (WHERE m.direction = 'outbound')     as sent
       FROM campaigns c
       LEFT JOIN campaign_enrollments e ON e.campaign_id = c.id
       LEFT JOIN conversations cv ON cv.target_id = e.target_id
       LEFT JOIN messages m ON m.conversation_id = cv.id
       GROUP BY c.id
       ORDER BY c.created_at DESC`
        );
        return reply.send(campaigns);
    });

    // GET /api/campaigns/:id with steps + enrollments
    app.get('/:id', async (req, reply) => {
        const { id } = req.params as any;
        const campaign = await queryOne<Campaign>('SELECT * FROM campaigns WHERE id = $1', [id]);
        if (!campaign) return reply.code(404).send({ error: 'Not found' });
        const steps = await query<CampaignStep>('SELECT * FROM campaign_steps WHERE campaign_id = $1 ORDER BY step_order', [id]);
        const enrollments = await query<CampaignEnrollment>(
            'SELECT * FROM campaign_enrollments WHERE campaign_id = $1 ORDER BY enrolled_at DESC LIMIT 100', [id]
        );
        return reply.send({ ...campaign, steps, enrollments });
    });

    // POST /api/campaigns — create campaign with steps
    app.post('/', async (req, reply) => {
        const body = CampaignSchema.parse(req.body);
        const campaign = await queryOne<Campaign>(
            `INSERT INTO campaigns (name, type, status, max_per_day)
       VALUES ($1,$2,'active',$3) RETURNING *`,
            [body.name, body.type, body.max_per_day]
        );
        if (!campaign) return reply.code(500).send({ error: 'Failed to create campaign' });

        for (const step of body.steps) {
            await query(
                `INSERT INTO campaign_steps (campaign_id, step_order, subject_tpl, body_tpl, delay_days)
         VALUES ($1,$2,$3,$4,$5)`,
                [campaign.id, step.step_order, step.subject_tpl, step.body_tpl, step.delay_days]
            );
        }

        const steps = await query<CampaignStep>('SELECT * FROM campaign_steps WHERE campaign_id = $1 ORDER BY step_order', [campaign.id]);
        return reply.code(201).send({ ...campaign, steps });
    });

    // PUT /api/campaigns/:id/status
    app.put('/:id/status', async (req, reply) => {
        const { id } = req.params as any;
        const { status } = z.object({ status: z.enum(['active', 'paused', 'ended']) }).parse(req.body);
        const campaign = await queryOne<Campaign>(
            `UPDATE campaigns SET status = $1 WHERE id = $2 RETURNING *`,
            [status, id]
        );
        if (!campaign) return reply.code(404).send({ error: 'Not found' });
        return reply.send(campaign);
    });

    // POST /api/campaigns/:id/enroll — enroll targets
    app.post('/:id/enroll', async (req, reply) => {
        const { id } = req.params as any;
        const { targets } = EnrollSchema.parse(req.body);

        // Check campaign exists and has steps
        const steps = await query<CampaignStep>(
            'SELECT * FROM campaign_steps WHERE campaign_id = $1 ORDER BY step_order', [id]
        );
        if (!steps.length) return reply.code(400).send({ error: 'Campaign has no steps' });

        const enrolled: CampaignEnrollment[] = [];
        for (const t of targets) {
            // Skip already active enrollment
            const existing = await queryOne(
                `SELECT id FROM campaign_enrollments WHERE campaign_id = $1 AND target_id = $2 AND status = 'active'`,
                [id, t.target_id]
            );
            if (existing) continue;

            const e = await queryOne<CampaignEnrollment>(
                `INSERT INTO campaign_enrollments (campaign_id, target_type, target_id, current_step, status, next_send_at)
         VALUES ($1,$2,$3,0,'active', NOW()) RETURNING *`,
                [id, t.target_type, t.target_id]
            );
            if (e) enrolled.push(e);
        }

        return reply.code(201).send({ enrolled: enrolled.length, enrollments: enrolled });
    });

    // DELETE /api/campaigns/:id
    app.delete('/:id', async (req, reply) => {
        const { id } = req.params as any;
        await query('DELETE FROM campaigns WHERE id = $1', [id]);
        return reply.code(204).send();
    });
}

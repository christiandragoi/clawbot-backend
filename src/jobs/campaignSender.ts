import { query, queryOne } from '../db/client';
import { sendMail } from '../lib/mailer';
import { renderTemplate } from '../lib/templates';
import type { CampaignEnrollment, CampaignStep, Campaign } from '../types';

interface EnrollmentWithDetails extends CampaignEnrollment {
    campaign_max_per_day: number;
    campaign_status: string;
    // Target info
    target_name: string;
    target_email: string | null;
    target_company: string | null;
    target_location: string | null;
}

export async function runCampaignSender(): Promise<void> {
    // Get all active enrollments where next_send_at <= now
    const enrollments = await query<EnrollmentWithDetails>(
        `SELECT
       e.*,
       c.max_per_day       as campaign_max_per_day,
       c.status            as campaign_status,
       COALESCE(comp.name, cand.name, '')          as target_name,
       COALESCE(comp.domain, '')                   as target_company,
       COALESCE(comp.region, cand.location, '')    as target_location,
       COALESCE(
         (SELECT email FROM contacts WHERE company_id = comp.id AND email IS NOT NULL LIMIT 1),
         cand.email
       )                                           as target_email
     FROM campaign_enrollments e
     JOIN campaigns c ON c.id = e.campaign_id
     LEFT JOIN companies comp ON e.target_type = 'company' AND comp.id = e.target_id
     LEFT JOIN candidates cand ON e.target_type = 'candidate' AND cand.id = e.target_id
     WHERE e.status = 'active'
       AND e.next_send_at <= NOW()
       AND c.status = 'active'
     ORDER BY e.next_send_at ASC
     LIMIT 50`
    );

    if (enrollments.length === 0) return;

    // Per-campaign rate limit tracking
    const sentToday: Record<string, number> = {};

    for (const e of enrollments) {
        try {
            // Enforce daily rate limit per campaign
            if (!sentToday[e.campaign_id]) {
                const count = await queryOne<{ cnt: string }>(
                    `SELECT COUNT(*) as cnt FROM messages m
           JOIN conversations cv ON cv.id = m.conversation_id
           JOIN campaign_enrollments en ON en.target_id = cv.target_id AND en.campaign_id = $1
           WHERE m.direction = 'outbound'
             AND m.received_at >= NOW() - INTERVAL '24 hours'`,
                    [e.campaign_id]
                );
                sentToday[e.campaign_id] = parseInt(count?.cnt || '0');
            }

            if (sentToday[e.campaign_id] >= e.campaign_max_per_day) {
                console.log(`[campaignSender] Daily limit reached for campaign ${e.campaign_id}`);
                continue;
            }

            if (!e.target_email) {
                console.warn(`[campaignSender] No email for ${e.target_type}:${e.target_id} — skipping`);
                await query(
                    `UPDATE campaign_enrollments SET status = 'error', stop_reason = 'no_email' WHERE id = $1`,
                    [e.id]
                );
                continue;
            }

            // Get the next step to send
            const step = await queryOne<CampaignStep>(
                'SELECT * FROM campaign_steps WHERE campaign_id = $1 AND step_order = $2',
                [e.campaign_id, e.current_step]
            );

            if (!step) {
                // All steps sent — mark complete
                await query(
                    `UPDATE campaign_enrollments SET status = 'completed', stopped_at = NOW(), stop_reason = 'all_steps_sent' WHERE id = $1`,
                    [e.id]
                );
                continue;
            }

            // Render template
            const vars: Record<string, string> = {
                name: e.target_name,
                company: e.target_company || e.target_name,
                location: e.target_location || 'Bayern / BW',
                title: e.target_company || e.target_name,
                region: e.target_location || 'Bayern',
            };

            const subject = renderTemplate(step.subject_tpl, vars);
            const body = renderTemplate(step.body_tpl, vars);

            // Find or create conversation
            let conv = await queryOne<{ id: string; thread_id: string | null }>(
                `SELECT id, thread_id FROM conversations WHERE target_type = $1 AND target_id = $2 LIMIT 1`,
                [e.target_type, e.target_id]
            );

            if (!conv) {
                conv = await queryOne<{ id: string; thread_id: string | null }>(
                    `INSERT INTO conversations (target_type, target_id, mailbox, subject, status)
           VALUES ($1,$2,$3,$4,'open') RETURNING id, thread_id`,
                    [e.target_type, e.target_id, e.target_email, subject]
                );
            }

            // Send email
            const sendResult = await sendMail({
                to: e.target_email,
                subject,
                text: body,
            });

            // Record message
            await query(
                `INSERT INTO messages (conversation_id, direction, from_addr, to_addr, message_id_header, subject, body_text)
         VALUES ($1,'outbound',(SELECT imap_user FROM (SELECT value_encrypted FROM settings WHERE key='imap_user') sq LIMIT 1),$2,$3,$4,$5)`,
                [conv!.id, e.target_email, sendResult.messageId, subject, body]
            );

            // Update conversation last_message_at
            await query(`UPDATE conversations SET last_message_at = NOW() WHERE id = $1`, [conv!.id]);

            // Advance enrollment to next step
            const nextStep = await queryOne<CampaignStep>(
                'SELECT * FROM campaign_steps WHERE campaign_id = $1 AND step_order = $2',
                [e.campaign_id, e.current_step + 1]
            );

            if (nextStep) {
                const nextSendAt = new Date();
                nextSendAt.setDate(nextSendAt.getDate() + nextStep.delay_days);
                await query(
                    `UPDATE campaign_enrollments
           SET current_step = $1, next_send_at = $2
           WHERE id = $3`,
                    [e.current_step + 1, nextSendAt.toISOString(), e.id]
                );
            } else {
                // No more steps
                await query(
                    `UPDATE campaign_enrollments SET status = 'completed', stopped_at = NOW(), stop_reason = 'all_steps_sent' WHERE id = $1`,
                    [e.id]
                );
            }

            sentToday[e.campaign_id]++;
            console.log(`[campaignSender] Sent step ${e.current_step} to ${e.target_email} (campaign ${e.campaign_id})`);

            // Activity log
            await query(
                `INSERT INTO activity_log (entity_type, entity_id, action, detail)
         VALUES ($1, $2, 'email_sent', $3)`,
                [e.target_type, e.target_id, `Step ${e.current_step}: ${subject}`]
            );
        } catch (err: any) {
            console.error(`[campaignSender] Error for enrollment ${e.id}: ${err.message}`);
            await query(
                `UPDATE campaign_enrollments SET status = 'error', stop_reason = $1 WHERE id = $2`,
                [err.message.substring(0, 500), e.id]
            );
        }
    }
}

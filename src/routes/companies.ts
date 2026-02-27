import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { query, queryOne } from '../db/client';
import type { Company, Contact } from '../types';

const CompanySchema = z.object({
    name: z.string().min(1),
    domain: z.string().nullable().optional(),
    industry: z.string().nullable().optional(),
    region: z.string().nullable().optional(),
    tags: z.array(z.string()).default([]),
    notes: z.string().nullable().optional(),
    stage: z.enum(['target', 'contacted', 'interested', 'meeting', 'proposal', 'won', 'lost']).default('target'),
});

const ContactSchema = z.object({
    name: z.string().min(1),
    email: z.string().email().nullable().optional(),
    phone: z.string().nullable().optional(),
    title: z.string().nullable().optional(),
    notes: z.string().nullable().optional(),
});

export async function companiesRouter(app: FastifyInstance) {
    // GET /api/companies
    app.get('/', async (req, reply) => {
        const { stage, region } = req.query as any;
        let where = 'WHERE 1=1';
        const params: any[] = [];

        if (stage) { params.push(stage); where += ` AND stage = $${params.length}`; }
        if (region) { params.push(region); where += ` AND region = $${params.length}`; }

        const companies = await query<Company>(
            `SELECT * FROM companies ${where} ORDER BY updated_at DESC`,
            params
        );
        return reply.send(companies);
    });

    // GET /api/companies/:id (with contacts + deals + activity)
    app.get('/:id', async (req, reply) => {
        const { id } = req.params as any;
        const company = await queryOne<Company>('SELECT * FROM companies WHERE id = $1', [id]);
        if (!company) return reply.code(404).send({ error: 'Not found' });

        const contacts = await query<Contact>('SELECT * FROM contacts WHERE company_id = $1 ORDER BY created_at', [id]);
        const deals = await query('SELECT * FROM deals WHERE company_id = $1 ORDER BY updated_at DESC', [id]);
        const activity = await query(
            'SELECT * FROM activity_log WHERE entity_type = $1 AND entity_id = $2 ORDER BY created_at DESC LIMIT 50',
            ['company', id]
        );

        return reply.send({ ...company, contacts, deals, activity });
    });

    // POST /api/companies
    app.post('/', async (req, reply) => {
        const body = CompanySchema.parse(req.body);
        const company = await queryOne<Company>(
            `INSERT INTO companies (name, domain, industry, region, tags, notes, stage)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
            [body.name, body.domain, body.industry, body.region, body.tags, body.notes, body.stage]
        );
        await query(`INSERT INTO activity_log (entity_type, entity_id, action) VALUES ('company', $1, 'created')`, [company!.id]);
        return reply.code(201).send(company);
    });

    // PUT /api/companies/:id
    app.put('/:id', async (req, reply) => {
        const { id } = req.params as any;
        const body = CompanySchema.partial().parse(req.body);

        const sets: string[] = [];
        const vals: any[] = [];
        Object.entries(body).forEach(([k, v]) => { vals.push(v); sets.push(`${k} = $${vals.length}`); });

        if (!sets.length) return reply.code(400).send({ error: 'Nothing to update' });
        sets.push(`updated_at = NOW()`);
        vals.push(id);

        const company = await queryOne<Company>(
            `UPDATE companies SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING *`,
            vals
        );
        if (!company) return reply.code(404).send({ error: 'Not found' });
        await query(`INSERT INTO activity_log (entity_type, entity_id, action, detail) VALUES ('company', $1, 'updated_stage', $2)`, [id, body.stage]);
        return reply.send(company);
    });

    // DELETE /api/companies/:id
    app.delete('/:id', async (req, reply) => {
        const { id } = req.params as any;
        await query('DELETE FROM companies WHERE id = $1', [id]);
        return reply.code(204).send();
    });

    // ─── Contacts sub-resource ────────────────────────────────────────────────

    // GET /api/companies/:id/contacts
    app.get('/:id/contacts', async (req, reply) => {
        const { id } = req.params as any;
        const contacts = await query<Contact>('SELECT * FROM contacts WHERE company_id = $1 ORDER BY created_at', [id]);
        return reply.send(contacts);
    });

    // POST /api/companies/:id/contacts
    app.post('/:id/contacts', async (req, reply) => {
        const { id } = req.params as any;
        const body = ContactSchema.parse(req.body);
        const contact = await queryOne<Contact>(
            `INSERT INTO contacts (company_id, name, email, phone, title, notes)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
            [id, body.name, body.email, body.phone, body.title, body.notes]
        );
        return reply.code(201).send(contact);
    });

    // DELETE /api/companies/:companyId/contacts/:contactId
    app.delete('/:companyId/contacts/:contactId', async (req, reply) => {
        const { contactId } = req.params as any;
        await query('DELETE FROM contacts WHERE id = $1', [contactId]);
        return reply.code(204).send();
    });
}

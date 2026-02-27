"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.companiesRouter = companiesRouter;
const zod_1 = require("zod");
const client_1 = require("../db/client");
const CompanySchema = zod_1.z.object({
    name: zod_1.z.string().min(1),
    domain: zod_1.z.string().nullable().optional(),
    industry: zod_1.z.string().nullable().optional(),
    region: zod_1.z.string().nullable().optional(),
    tags: zod_1.z.array(zod_1.z.string()).default([]),
    notes: zod_1.z.string().nullable().optional(),
    stage: zod_1.z.enum(['target', 'contacted', 'interested', 'meeting', 'proposal', 'won', 'lost']).default('target'),
});
const ContactSchema = zod_1.z.object({
    name: zod_1.z.string().min(1),
    email: zod_1.z.string().email().nullable().optional(),
    phone: zod_1.z.string().nullable().optional(),
    title: zod_1.z.string().nullable().optional(),
    notes: zod_1.z.string().nullable().optional(),
});
async function companiesRouter(app) {
    // GET /api/companies
    app.get('/', async (req, reply) => {
        const { stage, region } = req.query;
        let where = 'WHERE 1=1';
        const params = [];
        if (stage) {
            params.push(stage);
            where += ` AND stage = $${params.length}`;
        }
        if (region) {
            params.push(region);
            where += ` AND region = $${params.length}`;
        }
        const companies = await (0, client_1.query)(`SELECT * FROM companies ${where} ORDER BY updated_at DESC`, params);
        return reply.send(companies);
    });
    // GET /api/companies/:id (with contacts + deals + activity)
    app.get('/:id', async (req, reply) => {
        const { id } = req.params;
        const company = await (0, client_1.queryOne)('SELECT * FROM companies WHERE id = $1', [id]);
        if (!company)
            return reply.code(404).send({ error: 'Not found' });
        const contacts = await (0, client_1.query)('SELECT * FROM contacts WHERE company_id = $1 ORDER BY created_at', [id]);
        const deals = await (0, client_1.query)('SELECT * FROM deals WHERE company_id = $1 ORDER BY updated_at DESC', [id]);
        const activity = await (0, client_1.query)('SELECT * FROM activity_log WHERE entity_type = $1 AND entity_id = $2 ORDER BY created_at DESC LIMIT 50', ['company', id]);
        return reply.send({ ...company, contacts, deals, activity });
    });
    // POST /api/companies
    app.post('/', async (req, reply) => {
        const body = CompanySchema.parse(req.body);
        const company = await (0, client_1.queryOne)(`INSERT INTO companies (name, domain, industry, region, tags, notes, stage)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`, [body.name, body.domain, body.industry, body.region, body.tags, body.notes, body.stage]);
        await (0, client_1.query)(`INSERT INTO activity_log (entity_type, entity_id, action) VALUES ('company', $1, 'created')`, [company.id]);
        return reply.code(201).send(company);
    });
    // PUT /api/companies/:id
    app.put('/:id', async (req, reply) => {
        const { id } = req.params;
        const body = CompanySchema.partial().parse(req.body);
        const sets = [];
        const vals = [];
        Object.entries(body).forEach(([k, v]) => { vals.push(v); sets.push(`${k} = $${vals.length}`); });
        if (!sets.length)
            return reply.code(400).send({ error: 'Nothing to update' });
        sets.push(`updated_at = NOW()`);
        vals.push(id);
        const company = await (0, client_1.queryOne)(`UPDATE companies SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING *`, vals);
        if (!company)
            return reply.code(404).send({ error: 'Not found' });
        await (0, client_1.query)(`INSERT INTO activity_log (entity_type, entity_id, action, detail) VALUES ('company', $1, 'updated_stage', $2)`, [id, body.stage]);
        return reply.send(company);
    });
    // DELETE /api/companies/:id
    app.delete('/:id', async (req, reply) => {
        const { id } = req.params;
        await (0, client_1.query)('DELETE FROM companies WHERE id = $1', [id]);
        return reply.code(204).send();
    });
    // ─── Contacts sub-resource ────────────────────────────────────────────────
    // GET /api/companies/:id/contacts
    app.get('/:id/contacts', async (req, reply) => {
        const { id } = req.params;
        const contacts = await (0, client_1.query)('SELECT * FROM contacts WHERE company_id = $1 ORDER BY created_at', [id]);
        return reply.send(contacts);
    });
    // POST /api/companies/:id/contacts
    app.post('/:id/contacts', async (req, reply) => {
        const { id } = req.params;
        const body = ContactSchema.parse(req.body);
        const contact = await (0, client_1.queryOne)(`INSERT INTO contacts (company_id, name, email, phone, title, notes)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [id, body.name, body.email, body.phone, body.title, body.notes]);
        return reply.code(201).send(contact);
    });
    // DELETE /api/companies/:companyId/contacts/:contactId
    app.delete('/:companyId/contacts/:contactId', async (req, reply) => {
        const { contactId } = req.params;
        await (0, client_1.query)('DELETE FROM contacts WHERE id = $1', [contactId]);
        return reply.code(204).send();
    });
}
//# sourceMappingURL=companies.js.map
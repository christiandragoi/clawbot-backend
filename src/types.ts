// ─── Shared Types ─────────────────────────────────────────────────────────────

export type RegionCode = 'BY' | 'BW' | 'OTHER' | null;

export interface Source {
    id: string;
    name: string;
    url: string;
    type: 'career_page' | 'job_board' | 'serp' | 'rss';
    region: RegionCode;
    keywords: string[];
    is_active: boolean;
    last_scraped_at: string | null;
    created_at: string;
}

export interface Role {
    id: string;
    source_id: string | null;
    company_name: string;
    company_domain: string | null;
    title: string;
    location: string | null;
    region: RegionCode;
    employment_type: string | null;
    posted_at: string | null;
    apply_url: string | null;
    source_url: string | null;
    source_type: string | null;
    external_id: string | null;
    tags: string[];
    score: number;
    first_seen_at: string;
    last_seen_at: string;
    is_active: boolean;
}

export interface Company {
    id: string;
    name: string;
    domain: string | null;
    industry: string | null;
    region: string | null;
    tags: string[];
    notes: string | null;
    stage: 'target' | 'contacted' | 'interested' | 'meeting' | 'proposal' | 'won' | 'lost';
    created_at: string;
    updated_at: string;
}

export interface Contact {
    id: string;
    company_id: string;
    name: string;
    email: string | null;
    phone: string | null;
    title: string | null;
    notes: string | null;
    created_at: string;
}

export interface Deal {
    id: string;
    company_id: string;
    stage: string;
    value: number | null;
    notes: string | null;
    created_at: string;
    updated_at: string;
}

export interface Candidate {
    id: string;
    name: string;
    title: string | null;
    location: string | null;
    skills: string[];
    linkedin_url: string | null;
    email: string | null;
    notes: string | null;
    stage: 'sourced' | 'contacted' | 'replied' | 'qualified' | 'submitted' | 'interview' | 'placed';
    created_at: string;
    updated_at: string;
}

export interface Campaign {
    id: string;
    name: string;
    type: 'client' | 'candidate';
    status: 'active' | 'paused' | 'ended';
    max_per_day: number;
    created_at: string;
}

export interface CampaignStep {
    id: string;
    campaign_id: string;
    step_order: number;
    subject_tpl: string;
    body_tpl: string;
    delay_days: number;
}

export interface CampaignEnrollment {
    id: string;
    campaign_id: string;
    target_type: 'company' | 'candidate';
    target_id: string;
    current_step: number;
    status: 'active' | 'replied' | 'stopped' | 'completed' | 'error';
    enrolled_at: string;
    next_send_at: string;
    stopped_at: string | null;
    stop_reason: string | null;
}

export interface Conversation {
    id: string;
    target_type: 'company' | 'candidate' | null;
    target_id: string | null;
    mailbox: string;
    thread_id: string | null;
    subject: string | null;
    status: 'open' | 'done';
    last_message_at: string;
    created_at: string;
}

export interface Message {
    id: string;
    conversation_id: string;
    direction: 'outbound' | 'inbound';
    from_addr: string;
    to_addr: string;
    message_id_header: string | null;
    in_reply_to: string | null;
    subject: string | null;
    body_text: string | null;
    received_at: string;
}

export interface RawRoleData {
    company_name: string;
    company_domain?: string;
    title: string;
    location?: string;
    employment_type?: string;
    posted_at?: string;
    apply_url?: string;
    source_url: string;
    external_id?: string;
    tags?: string[];
}

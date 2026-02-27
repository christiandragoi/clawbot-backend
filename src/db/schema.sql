-- CD Recruiting OS — Full Database Schema
-- Run: psql $DATABASE_URL < schema.sql
-- or use the migrate.ts script

-- ─── Extensions ──────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─── Sources ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sources (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  url         TEXT NOT NULL UNIQUE,
  type        TEXT NOT NULL DEFAULT 'career_page'
                CHECK (type IN ('career_page','job_board','serp','rss')),
  region      TEXT,            -- 'BY', 'BW', 'DE', NULL = all
  keywords    TEXT[] DEFAULT '{}',
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  last_scraped_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Roles ───────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS roles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id       UUID REFERENCES sources(id) ON DELETE SET NULL,
  company_name    TEXT NOT NULL,
  company_domain  TEXT,
  title           TEXT NOT NULL,
  location        TEXT,
  region          TEXT,         -- 'BY', 'BW', 'OTHER'
  employment_type TEXT,
  posted_at       TIMESTAMPTZ,
  apply_url       TEXT,
  source_url      TEXT,
  source_type     TEXT,
  external_id     TEXT,
  tags            TEXT[] DEFAULT '{}',
  score           SMALLINT NOT NULL DEFAULT 0,  -- 0-100 rail relevance
  first_seen_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active       BOOLEAN NOT NULL DEFAULT TRUE
);

-- Dedup index: same title+company+location (case-insensitive)
CREATE UNIQUE INDEX IF NOT EXISTS roles_dedup_idx
  ON roles (lower(title), lower(company_name), lower(COALESCE(location,'')));

CREATE INDEX IF NOT EXISTS roles_region_idx ON roles (region);
CREATE INDEX IF NOT EXISTS roles_first_seen_idx ON roles (first_seen_at DESC);
CREATE INDEX IF NOT EXISTS roles_score_idx ON roles (score DESC);

-- ─── Companies (Client CRM) ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS companies (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  domain      TEXT,
  industry    TEXT,
  region      TEXT,
  tags        TEXT[] DEFAULT '{}',
  notes       TEXT,
  stage       TEXT NOT NULL DEFAULT 'target'
                CHECK (stage IN ('target','contacted','interested','meeting','proposal','won','lost')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Contacts ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS contacts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  UUID REFERENCES companies(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  email       TEXT,
  phone       TEXT,
  title       TEXT,
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Deals ───────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS deals (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id  UUID REFERENCES companies(id) ON DELETE CASCADE,
  stage       TEXT NOT NULL DEFAULT 'target'
                CHECK (stage IN ('target','contacted','interested','meeting','proposal','won','lost')),
  value       NUMERIC(12,2),
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Candidates (Talent Pipeline) ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS candidates (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  title         TEXT,
  location      TEXT,
  skills        TEXT[] DEFAULT '{}',
  linkedin_url  TEXT,
  email         TEXT,
  notes         TEXT,
  stage         TEXT NOT NULL DEFAULT 'sourced'
                  CHECK (stage IN ('sourced','contacted','replied','qualified','submitted','interview','placed')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Campaigns ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS campaigns (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL,
  type          TEXT NOT NULL CHECK (type IN ('client','candidate')),
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','ended')),
  max_per_day   INT NOT NULL DEFAULT 30,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS campaign_steps (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id   UUID REFERENCES campaigns(id) ON DELETE CASCADE,
  step_order    SMALLINT NOT NULL,
  subject_tpl   TEXT NOT NULL,
  body_tpl      TEXT NOT NULL,
  delay_days    SMALLINT NOT NULL DEFAULT 0,
  UNIQUE (campaign_id, step_order)
);

CREATE TABLE IF NOT EXISTS campaign_enrollments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id     UUID REFERENCES campaigns(id) ON DELETE CASCADE,
  target_type     TEXT NOT NULL CHECK (target_type IN ('company','candidate')),
  target_id       UUID NOT NULL,
  current_step    SMALLINT NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'active'
                    CHECK (status IN ('active','replied','stopped','completed','error')),
  enrolled_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  next_send_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  stopped_at      TIMESTAMPTZ,
  stop_reason     TEXT
);

CREATE INDEX IF NOT EXISTS enrolled_next_send_idx ON campaign_enrollments (next_send_at)
  WHERE status = 'active';

-- ─── Conversations (Inbox) ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS conversations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type     TEXT CHECK (target_type IN ('company','candidate')),
  target_id       UUID,
  mailbox         TEXT NOT NULL,
  thread_id       TEXT,           -- IMAP UID thread reference
  subject         TEXT,
  status          TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','done')),
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS conv_thread_idx ON conversations (thread_id);
CREATE INDEX IF NOT EXISTS conv_last_msg_idx ON conversations (last_message_at DESC);

-- ─── Messages ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS messages (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id   UUID REFERENCES conversations(id) ON DELETE CASCADE,
  direction         TEXT NOT NULL CHECK (direction IN ('outbound','inbound')),
  from_addr         TEXT NOT NULL,
  to_addr           TEXT NOT NULL,
  message_id_header TEXT,            -- from email Message-ID header
  in_reply_to       TEXT,
  subject           TEXT,
  body_text         TEXT,
  received_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS msg_message_id_idx ON messages (message_id_header);
CREATE INDEX IF NOT EXISTS msg_conv_idx ON messages (conversation_id, received_at DESC);

-- ─── Settings (encrypted key/value) ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS settings (
  key             TEXT PRIMARY KEY,
  value_encrypted TEXT NOT NULL,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Activity log ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS activity_log (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT,   -- 'company','candidate','role','campaign'
  entity_id   UUID,
  action      TEXT NOT NULL,
  detail      TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS activity_entity_idx ON activity_log (entity_type, entity_id, created_at DESC);

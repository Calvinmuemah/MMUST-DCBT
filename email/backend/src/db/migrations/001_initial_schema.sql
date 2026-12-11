-- MOST DCBT Research Portal - Initial PostgreSQL Schema
-- All tables use parameterized queries via pg (no ORM).
-- Contact PII (participant_contacts) is strictly separated from research/progression records.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS schema_migrations (
  id SERIAL PRIMARY KEY,
  filename TEXT NOT NULL UNIQUE,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'research_admin', 'analyst')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_code TEXT NOT NULL UNIQUE,
  access_token_hash TEXT NOT NULL UNIQUE,
  school TEXT NOT NULL,
  programme TEXT NOT NULL,
  batch_number INTEGER,
  year_of_study TEXT NOT NULL,
  gender TEXT,
  consent_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (consent_status IN ('pending', 'consented', 'declined', 'withdrawn')),
  consent_recorded_at TIMESTAMPTZ,
  consent_version TEXT,
  opened_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  last_activity_at TIMESTAMPTZ,
  withdrawn_at TIMESTAMPTZ,
  withdrawal_reason TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT participants_batch_number_positive
    CHECK (batch_number IS NULL OR batch_number > 0)
);

CREATE TABLE IF NOT EXISTS participant_contacts (
  participant_id UUID PRIMARY KEY REFERENCES participants(id) ON DELETE CASCADE,
  student_number TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone_number TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS participant_token_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id UUID NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS questionnaires (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sequence_number INTEGER NOT NULL UNIQUE CHECK (sequence_number >= 1 AND sequence_number <= 10),
  title TEXT NOT NULL,
  google_form_id TEXT NOT NULL DEFAULT '',
  google_form_url TEXT NOT NULL DEFAULT '',
  participant_code_entry_id TEXT NOT NULL DEFAULT '',
  participant_code_question TEXT NOT NULL DEFAULT 'Participant Reference Code',
  description TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '',
  estimated_minutes INTEGER NOT NULL DEFAULT 10 CHECK (estimated_minutes > 0),
  allow_embed BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS questionnaire_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id UUID NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  questionnaire_id UUID NOT NULL REFERENCES questionnaires(id) ON DELETE RESTRICT,
  google_response_id TEXT NOT NULL UNIQUE,
  submitted_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source TEXT NOT NULL DEFAULT 'google_apps_script',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_participant_questionnaire UNIQUE (participant_id, questionnaire_id)
);

CREATE TABLE IF NOT EXISTS email_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  subject TEXT NOT NULL,
  body_template TEXT NOT NULL,
  target_filter JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'sending', 'paused', 'completed', 'failed')),
  created_by UUID REFERENCES admins(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS email_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID REFERENCES email_campaigns(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  recipient TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sent', 'failed', 'skipped')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  provider_message_id TEXT,
  error_message TEXT,
  next_retry_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_email_logs_campaign_participant
  ON email_logs (campaign_id, participant_id)
  WHERE campaign_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID REFERENCES admins(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS portal_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  portal_title TEXT NOT NULL,
  welcome_message TEXT NOT NULL,
  estimated_total_minutes INTEGER NOT NULL DEFAULT 35 CHECK (estimated_total_minutes > 0),
  consent_version TEXT NOT NULL DEFAULT 'v1-placeholder',
  consent_title TEXT NOT NULL,
  consent_text TEXT NOT NULL,
  privacy_notice TEXT NOT NULL,
  research_institution TEXT NOT NULL,
  research_contact_name TEXT NOT NULL,
  research_contact_email TEXT NOT NULL,
  research_contact_phone TEXT NOT NULL,
  completion_message TEXT NOT NULL,
  completion_next_steps TEXT NOT NULL,
  withdrawal_instructions TEXT NOT NULL,
  data_retention_days INTEGER NOT NULL DEFAULT 1825 CHECK (data_retention_days >= 30),
  updated_by UUID REFERENCES admins(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance across 2,323+ participants
CREATE INDEX IF NOT EXISTS idx_participants_code ON participants (participant_code);
CREATE INDEX IF NOT EXISTS idx_participants_token_hash ON participants (access_token_hash);
CREATE INDEX IF NOT EXISTS idx_participants_school_prog_year ON participants (school, programme, year_of_study);
CREATE INDEX IF NOT EXISTS idx_participants_completed_at ON participants (completed_at);
CREATE INDEX IF NOT EXISTS idx_participants_active ON participants (is_active);
CREATE INDEX IF NOT EXISTS idx_participant_contacts_email ON participant_contacts (email);
CREATE INDEX IF NOT EXISTS idx_participant_contacts_student_num ON participant_contacts (student_number);
CREATE INDEX IF NOT EXISTS idx_participant_token_history_hash ON participant_token_history (token_hash);
CREATE INDEX IF NOT EXISTS idx_participant_token_history_participant ON participant_token_history (participant_id);
CREATE INDEX IF NOT EXISTS idx_submissions_participant ON questionnaire_submissions (participant_id);
CREATE INDEX IF NOT EXISTS idx_submissions_questionnaire ON questionnaire_submissions (questionnaire_id);
CREATE INDEX IF NOT EXISTS idx_email_logs_campaign_status ON email_logs (campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_email_logs_participant_status ON email_logs (participant_id, status);
CREATE INDEX IF NOT EXISTS idx_email_logs_sent_at ON email_logs (sent_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_admin ON audit_logs (admin_id);

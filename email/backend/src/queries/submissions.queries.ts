import { PoolClient } from 'pg';
import { query } from '../db/pool.js';

export interface ParticipantPortalRecord {
  id: string;
  participant_code: string;
  consent_status: 'pending' | 'consented' | 'declined' | 'withdrawn';
  consent_recorded_at: Date | null;
  consent_version: string | null;
  opened_at: Date | null;
  started_at: Date | null;
  completed_at: Date | null;
  last_activity_at: Date | null;
  is_active: boolean;
}

export interface SubmissionRecord {
  id: string;
  participant_id: string;
  questionnaire_id: string;
  google_response_id: string;
  submitted_at: Date;
  verified_at: Date;
}

export async function findParticipantByTokenHash(
  tokenHash: string
): Promise<ParticipantPortalRecord | null> {
  const res = await query<ParticipantPortalRecord>(
    `SELECT p.id, p.participant_code, p.consent_status, p.consent_recorded_at,
            p.consent_version, p.opened_at, p.started_at, p.completed_at,
            p.last_activity_at, p.is_active
     FROM participants p
     LEFT JOIN participant_token_history pth
       ON pth.participant_id = p.id AND pth.token_hash = $1 AND pth.is_active = TRUE
     WHERE p.access_token_hash = $1 OR pth.id IS NOT NULL
     LIMIT 1`,
    [tokenHash]
  );
  return res.rows[0] ?? null;
}

export async function findParticipantByEmail(
  email: string
): Promise<ParticipantPortalRecord | null> {
  const res = await query<ParticipantPortalRecord>(
    `SELECT p.id, p.participant_code, p.consent_status, p.consent_recorded_at,
            p.consent_version, p.opened_at, p.started_at, p.completed_at,
            p.last_activity_at, p.is_active
     FROM participants p
     JOIN participant_contacts pc ON pc.participant_id = p.id
     WHERE LOWER(pc.email) = LOWER($1)
     LIMIT 1`,
    [email.trim()]
  );
  return res.rows[0] ?? null;
}

export async function touchParticipantOpened(participantId: string): Promise<void> {
  await query(
    `UPDATE participants
     SET opened_at = COALESCE(opened_at, NOW()),
         last_activity_at = NOW(),
         updated_at = NOW()
     WHERE id = $1`,
    [participantId]
  );
}

export async function touchParticipantActivity(participantId: string): Promise<void> {
  await query(
    `UPDATE participants
     SET last_activity_at = NOW(),
         updated_at = NOW()
     WHERE id = $1`,
    [participantId]
  );
}

export async function updateParticipantConsent(
  participantId: string,
  decision: 'consented' | 'declined',
  consentVersion: string
): Promise<ParticipantPortalRecord> {
  const res = await query<ParticipantPortalRecord>(
    `UPDATE participants
     SET consent_status = $2,
         consent_recorded_at = NOW(),
         consent_version = $3,
         started_at = CASE WHEN $2 = 'consented' THEN COALESCE(started_at, NOW()) ELSE started_at END,
         last_activity_at = NOW(),
         updated_at = NOW()
     WHERE id = $1
     RETURNING id, participant_code, consent_status, consent_recorded_at,
               consent_version, opened_at, started_at, completed_at,
               last_activity_at, is_active`,
    [participantId, decision, consentVersion]
  );
  return res.rows[0]!;
}

export async function listSubmissionsForParticipant(
  participantId: string,
  client?: PoolClient
): Promise<SubmissionRecord[]> {
  const sql = `
    SELECT id, participant_id, questionnaire_id, google_response_id, submitted_at, verified_at
    FROM questionnaire_submissions
    WHERE participant_id = $1
    ORDER BY verified_at ASC
  `;
  const res = client
    ? await client.query<SubmissionRecord>(sql, [participantId])
    : await query<SubmissionRecord>(sql, [participantId]);
  return res.rows;
}

export async function lockParticipantByCode(
  client: PoolClient,
  participantCode: string
): Promise<ParticipantPortalRecord | null> {
  const res = await client.query<ParticipantPortalRecord>(
    `SELECT id, participant_code, consent_status, consent_recorded_at,
            consent_version, opened_at, started_at, completed_at,
            last_activity_at, is_active
     FROM participants
     WHERE participant_code = $1
     FOR UPDATE`,
    [participantCode]
  );
  return res.rows[0] ?? null;
}

export async function findSubmissionByGoogleResponseId(
  client: PoolClient,
  googleResponseId: string
): Promise<SubmissionRecord | null> {
  const res = await client.query<SubmissionRecord>(
    `SELECT id, participant_id, questionnaire_id, google_response_id, submitted_at, verified_at
     FROM questionnaire_submissions
     WHERE google_response_id = $1`,
    [googleResponseId]
  );
  return res.rows[0] ?? null;
}

export async function findSubmissionByParticipantAndQuestionnaire(
  client: PoolClient,
  participantId: string,
  questionnaireId: string
): Promise<SubmissionRecord | null> {
  const res = await client.query<SubmissionRecord>(
    `SELECT id, participant_id, questionnaire_id, google_response_id, submitted_at, verified_at
     FROM questionnaire_submissions
     WHERE participant_id = $1 AND questionnaire_id = $2`,
    [participantId, questionnaireId]
  );
  return res.rows[0] ?? null;
}

export async function countIncompletePriorQuestionnaires(
  client: PoolClient,
  participantId: string,
  sequenceNumber: number
): Promise<number> {
  const res = await client.query<{ missing_count: number }>(
    `SELECT COUNT(*)::int AS missing_count
     FROM questionnaires q
     WHERE q.is_active = TRUE
       AND q.sequence_number < $2
       AND NOT EXISTS (
         SELECT 1 FROM questionnaire_submissions qs
         WHERE qs.participant_id = $1 AND qs.questionnaire_id = q.id
       )`,
    [participantId, sequenceNumber]
  );
  return res.rows[0]?.missing_count ?? 0;
}

export async function insertSubmission(
  client: PoolClient,
  input: {
    participantId: string;
    questionnaireId: string;
    googleResponseId: string;
    submittedAt: string;
  }
): Promise<SubmissionRecord> {
  const res = await client.query<SubmissionRecord>(
    `INSERT INTO questionnaire_submissions (
       participant_id, questionnaire_id, google_response_id, submitted_at, source
     ) VALUES ($1, $2, $3, $4::timestamptz, 'google_apps_script')
     RETURNING id, participant_id, questionnaire_id, google_response_id, submitted_at, verified_at`,
    [input.participantId, input.questionnaireId, input.googleResponseId, input.submittedAt]
  );
  return res.rows[0]!;
}

export async function updateParticipantProgressAfterSubmission(
  client: PoolClient,
  participantId: string
): Promise<boolean> {
  const incompleteRes = await client.query<{ remaining: number }>(
    `SELECT COUNT(*)::int AS remaining
     FROM questionnaires q
     WHERE q.is_active = TRUE
       AND NOT EXISTS (
         SELECT 1 FROM questionnaire_submissions qs
         WHERE qs.participant_id = $1 AND qs.questionnaire_id = q.id
       )`,
    [participantId]
  );

  const allCompleted = (incompleteRes.rows[0]?.remaining ?? 0) === 0;

  await client.query(
    `UPDATE participants
     SET started_at = COALESCE(started_at, NOW()),
         last_activity_at = NOW(),
         completed_at = CASE WHEN $2 THEN COALESCE(completed_at, NOW()) ELSE completed_at END,
         updated_at = NOW()
     WHERE id = $1`,
    [participantId, allCompleted]
  );

  return allCompleted;
}

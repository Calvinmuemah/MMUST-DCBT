import { PoolClient } from 'pg';
import { query } from '../db/pool.js';
import type { ParticipantListQuery } from '../schemas/participant.schema.js';

export interface ParticipantListItem {
  id: string;
  participant_code: string;
  student_number: string | null;
  full_name: string | null;
  email: string | null;
  phone_number: string | null;
  school: string;
  programme: string;
  year_of_study: string;
  gender: string | null;
  consent_status: 'pending' | 'consented' | 'declined' | 'withdrawn';
  is_active: boolean;
  opened_at: Date | null;
  started_at: Date | null;
  completed_at: Date | null;
  last_activity_at: Date | null;
  created_at: Date;
  completed_count: number;
  total_active_questionnaires: number;
  invitation_status: string;
  date_invited: Date | null;
}

export interface ParticipantDetailRow extends ParticipantListItem {
  consent_recorded_at: Date | null;
  consent_version: string | null;
  withdrawn_at: Date | null;
  withdrawal_reason: string | null;
}

export interface ParticipantSubmissionRow {
  questionnaire_id: string;
  sequence_number: number;
  title: string;
  google_response_id: string;
  submitted_at: Date;
  verified_at: Date;
}

export interface ParticipantEmailLogRow {
  id: string;
  campaign_id: string | null;
  campaign_name: string | null;
  recipient: string;
  status: string;
  attempt_count: number;
  provider_message_id: string | null;
  error_message: string | null;
  sent_at: Date | null;
  created_at: Date;
}

const SORT_COLUMN_MAP: Record<ParticipantListQuery['sortBy'], string> = {
  participant_code: 'p.participant_code',
  created_at: 'p.created_at',
  last_activity_at: 'p.last_activity_at',
  school: 'p.school',
  year_of_study: 'p.year_of_study',
  completed_count: 'completed_count'
};

export async function listParticipants(
  filters: ParticipantListQuery,
  includeContacts: boolean
): Promise<{ items: ParticipantListItem[]; total: number }> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.search) {
    params.push(`%${filters.search}%`);
    const idx = params.length;
    if (includeContacts) {
      conditions.push(
        `(p.participant_code ILIKE $${idx} OR pc.student_number ILIKE $${idx} OR pc.full_name ILIKE $${idx} OR pc.email ILIKE $${idx})`
      );
    } else {
      conditions.push(`(p.participant_code ILIKE $${idx} OR p.school ILIKE $${idx} OR p.programme ILIKE $${idx})`);
    }
  }

  if (filters.school) {
    params.push(filters.school);
    conditions.push(`p.school = $${params.length}`);
  }

  if (filters.programme) {
    params.push(filters.programme);
    conditions.push(`p.programme = $${params.length}`);
  }

  if (filters.yearOfStudy) {
    params.push(filters.yearOfStudy);
    conditions.push(`p.year_of_study = $${params.length}`);
  }

  if (filters.invitationStatus) {
    if (filters.invitationStatus === 'not_invited') {
      conditions.push(`latest_email.status IS NULL`);
    } else {
      params.push(filters.invitationStatus);
      conditions.push(`latest_email.status = $${params.length}`);
    }
  }

  if (filters.completionStatus) {
    switch (filters.completionStatus) {
      case 'withdrawn':
        conditions.push(`p.consent_status = 'withdrawn'`);
        break;
      case 'completed':
        conditions.push(`p.completed_at IS NOT NULL`);
        break;
      case 'in_progress':
        conditions.push(`p.completed_at IS NULL AND COALESCE(sub_counts.completed_count, 0) > 0`);
        break;
      case 'not_started':
        conditions.push(`p.completed_at IS NULL AND COALESCE(sub_counts.completed_count, 0) = 0`);
        break;
    }
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sortCol = SORT_COLUMN_MAP[filters.sortBy];
  const sortDir = filters.sortOrder === 'asc' ? 'ASC' : 'DESC';

  const baseFrom = `
    FROM participants p
    ${includeContacts ? 'LEFT JOIN participant_contacts pc ON pc.participant_id = p.id' : ''}
    LEFT JOIN LATERAL (
      SELECT COUNT(*)::int AS completed_count
      FROM questionnaire_submissions qs
      JOIN questionnaires q ON q.id = qs.questionnaire_id
      WHERE qs.participant_id = p.id AND q.is_active = TRUE
    ) sub_counts ON TRUE
    LEFT JOIN LATERAL (
      SELECT el.status, el.sent_at
      FROM email_logs el
      WHERE el.participant_id = p.id
      ORDER BY el.created_at DESC
      LIMIT 1
    ) latest_email ON TRUE
    CROSS JOIN (
      SELECT COUNT(*)::int AS total_active
      FROM questionnaires
      WHERE is_active = TRUE
    ) q_total
  `;

  const countResult = await query<{ total: number }>(
    `SELECT COUNT(*)::int AS total ${baseFrom} ${whereClause}`,
    params
  );
  const total = countResult.rows[0]?.total ?? 0;

  const limitIdx = params.length + 1;
  const offsetIdx = params.length + 2;
  const offset = (filters.page - 1) * filters.pageSize;

  const selectContacts = includeContacts
    ? `pc.student_number, pc.full_name, pc.email, pc.phone_number,`
    : `NULL::text AS student_number, NULL::text AS full_name, NULL::text AS email, NULL::text AS phone_number,`;

  const itemsResult = await query<ParticipantListItem>(
    `SELECT
       p.id,
       p.participant_code,
       ${selectContacts}
       p.school,
       p.programme,
       p.year_of_study,
       p.gender,
       p.consent_status,
       p.is_active,
       p.opened_at,
       p.started_at,
       p.completed_at,
       p.last_activity_at,
       p.created_at,
       COALESCE(sub_counts.completed_count, 0)::int AS completed_count,
       q_total.total_active::int AS total_active_questionnaires,
       COALESCE(latest_email.status, 'not_invited') AS invitation_status,
       latest_email.sent_at AS date_invited
     ${baseFrom}
     ${whereClause}
     ORDER BY ${sortCol} ${sortDir} NULLS LAST, p.created_at DESC
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    [...params, filters.pageSize, offset]
  );

  return { items: itemsResult.rows, total };
}

export async function getParticipantDetailById(
  id: string,
  includeContacts: boolean
): Promise<{
  participant: ParticipantDetailRow;
  submissions: ParticipantSubmissionRow[];
  emailLogs: ParticipantEmailLogRow[];
} | null> {
  const selectContacts = includeContacts
    ? `pc.student_number, pc.full_name, pc.email, pc.phone_number,`
    : `NULL::text AS student_number, NULL::text AS full_name, NULL::text AS email, NULL::text AS phone_number,`;

  const partResult = await query<ParticipantDetailRow>(
    `SELECT
       p.id,
       p.participant_code,
       ${selectContacts}
       p.school,
       p.programme,
       p.year_of_study,
       p.gender,
       p.consent_status,
       p.consent_recorded_at,
       p.consent_version,
       p.withdrawn_at,
       p.withdrawal_reason,
       p.is_active,
       p.opened_at,
       p.started_at,
       p.completed_at,
       p.last_activity_at,
       p.created_at,
       COALESCE((
         SELECT COUNT(*)::int FROM questionnaire_submissions qs
         JOIN questionnaires q ON q.id = qs.questionnaire_id
         WHERE qs.participant_id = p.id AND q.is_active = TRUE
       ), 0) AS completed_count,
       (SELECT COUNT(*)::int FROM questionnaires WHERE is_active = TRUE) AS total_active_questionnaires,
       COALESCE((
         SELECT el.status FROM email_logs el
         WHERE el.participant_id = p.id
         ORDER BY el.created_at DESC LIMIT 1
       ), 'not_invited') AS invitation_status,
       (
         SELECT el.sent_at FROM email_logs el
         WHERE el.participant_id = p.id
         ORDER BY el.created_at DESC LIMIT 1
       ) AS date_invited
     FROM participants p
     ${includeContacts ? 'LEFT JOIN participant_contacts pc ON pc.participant_id = p.id' : ''}
     WHERE p.id = $1`,
    [id]
  );

  const participant = partResult.rows[0];
  if (!participant) {
    return null;
  }

  const subResult = await query<ParticipantSubmissionRow>(
    `SELECT q.id AS questionnaire_id, q.sequence_number, q.title,
            qs.google_response_id, qs.submitted_at, qs.verified_at
     FROM questionnaire_submissions qs
     JOIN questionnaires q ON q.id = qs.questionnaire_id
     WHERE qs.participant_id = $1
     ORDER BY q.sequence_number ASC`,
    [id]
  );

  let emailLogs: ParticipantEmailLogRow[] = [];
  if (includeContacts) {
    const emailResult = await query<ParticipantEmailLogRow>(
      `SELECT el.id, el.campaign_id, ec.name AS campaign_name, el.recipient, el.status,
              el.attempt_count, el.provider_message_id, el.error_message, el.sent_at, el.created_at
       FROM email_logs el
       LEFT JOIN email_campaigns ec ON ec.id = el.campaign_id
       WHERE el.participant_id = $1
       ORDER BY el.created_at DESC`,
      [id]
    );
    emailLogs = emailResult.rows;
  }

  return {
    participant,
    submissions: subResult.rows,
    emailLogs
  };
}

export async function findExistingContactsSet(): Promise<{
  studentNumbers: Set<string>;
  emails: Set<string>;
  participantCodes: Set<string>;
  contactsByStudentNumber: Map<string, { participantId: string; email: string; batchNumber: number | null }>;
  contactsByEmail: Map<string, { participantId: string; studentNumber: string; batchNumber: number | null }>;
}> {
  const [contactsRes, codesRes] = await Promise.all([
    query<{
      participant_id: string;
      student_number: string;
      email: string;
      batch_number: number | null;
    }>(
      `SELECT pc.participant_id, pc.student_number, pc.email, p.batch_number
       FROM participant_contacts pc
       JOIN participants p ON p.id = pc.participant_id`
    ),
    query<{ participant_code: string }>('SELECT participant_code FROM participants')
  ]);

  return {
    studentNumbers: new Set(contactsRes.rows.map((r) => r.student_number.trim().toUpperCase())),
    emails: new Set(contactsRes.rows.map((r) => r.email.trim().toLowerCase())),
    participantCodes: new Set(codesRes.rows.map((r) => r.participant_code)),
    contactsByStudentNumber: new Map(
      contactsRes.rows.map((r) => [r.student_number.trim().toUpperCase(), {
        participantId: r.participant_id,
        email: r.email.trim().toLowerCase(),
        batchNumber: r.batch_number
      }])
    ),
    contactsByEmail: new Map(
      contactsRes.rows.map((r) => [r.email.trim().toLowerCase(), {
        participantId: r.participant_id,
        studentNumber: r.student_number.trim().toUpperCase(),
        batchNumber: r.batch_number
      }])
    )
  };
}

export async function insertParticipantWithContact(
  client: PoolClient,
  input: {
    participantCode: string;
    accessTokenHash: string;
    studentNumber: string;
    fullName: string;
    email: string;
    phoneNumber: string | null;
    school: string;
    programme: string;
    batchNumber?: number | null;
    yearOfStudy: string;
    gender: string | null;
  }
): Promise<string> {
  const partRes = await client.query<{ id: string }>(
    `INSERT INTO participants (
       participant_code, access_token_hash, school, programme, batch_number, year_of_study, gender
     ) VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [
      input.participantCode,
      input.accessTokenHash,
      input.school.trim(),
      input.programme.trim(),
      input.batchNumber ?? null,
      input.yearOfStudy.trim(),
      input.gender?.trim() || null
    ]
  );

  const participantId = partRes.rows[0]!.id;

  await client.query(
    `INSERT INTO participant_contacts (
       participant_id, student_number, full_name, email, phone_number
     ) VALUES ($1, $2, $3, $4, $5)`,
    [
      participantId,
      input.studentNumber.trim().toUpperCase(),
      input.fullName.trim(),
      input.email.trim().toLowerCase(),
      input.phoneNumber?.trim() || null
    ]
  );

  await client.query(
    `INSERT INTO participant_token_history (participant_id, token_hash, is_active)
     VALUES ($1, $2, TRUE)`,
    [participantId, input.accessTokenHash]
  );

  return participantId;
}

export async function rotateParticipantTokenHash(
  client: PoolClient,
  participantId: string,
  newTokenHash: string
): Promise<void> {
  await client.query(
    `UPDATE participants
     SET access_token_hash = $2, updated_at = NOW()
     WHERE id = $1`,
    [participantId, newTokenHash]
  );

  await client.query(
    `INSERT INTO participant_token_history (participant_id, token_hash, is_active)
     VALUES ($1, $2, TRUE)`,
    [participantId, newTokenHash]
  );
}

export async function getFilterOptions(): Promise<{
  schools: string[];
  programmes: string[];
  yearsOfStudy: string[];
}> {
  const [schools, programmes, years] = await Promise.all([
    query<{ val: string }>('SELECT DISTINCT school AS val FROM participants ORDER BY school ASC'),
    query<{ val: string }>('SELECT DISTINCT programme AS val FROM participants ORDER BY programme ASC'),
    query<{ val: string }>('SELECT DISTINCT year_of_study AS val FROM participants ORDER BY year_of_study ASC')
  ]);
  return {
    schools: schools.rows.map((r) => r.val),
    programmes: programmes.rows.map((r) => r.val),
    yearsOfStudy: years.rows.map((r) => r.val)
  };
}

export async function withdrawParticipantById(
  participantId: string,
  reason: string
): Promise<boolean> {
  const res = await query(
    `UPDATE participants
     SET consent_status = 'withdrawn',
         withdrawn_at = NOW(),
         withdrawal_reason = $2,
         is_active = FALSE,
         updated_at = NOW()
     WHERE id = $1`,
    [participantId, reason]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function purgeParticipantContactById(
  client: PoolClient,
  participantId: string
): Promise<boolean> {
  // Retains de-identified submission counts/timestamps if already recorded,
  // while removing personal contact identifiers & revoking invitation tokens.
  await client.query(
    `UPDATE participant_token_history
     SET is_active = FALSE, revoked_at = NOW()
     WHERE participant_id = $1`,
    [participantId]
  );
  await client.query(
    `UPDATE participants
     SET is_active = FALSE,
         consent_status = 'withdrawn',
         withdrawn_at = COALESCE(withdrawn_at, NOW()),
         updated_at = NOW()
     WHERE id = $1`,
    [participantId]
  );
  await client.query(
    `UPDATE email_logs
     SET recipient = '[REDACTED]'
     WHERE participant_id = $1`,
    [participantId]
  );
  const res = await client.query(
    `DELETE FROM participant_contacts WHERE participant_id = $1`,
    [participantId]
  );
  return (res.rowCount ?? 0) > 0;
}

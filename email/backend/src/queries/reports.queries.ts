import { query } from '../db/pool.js';
import type { ReportsFilterQuery } from '../schemas/reports.schema.js';

export interface DashboardSummaryMetrics {
  totalSampled: number;
  invitationsSent: number;
  invitationsPending: number;
  emailsFailed: number;
  participantsOpened: number;
  participantsStarted: number;
  completedAll: number;
  incompleteParticipants: number;
  questionnaireCompletions: Array<{
    sequenceNumber: number;
    title: string;
    completedCount: number;
  }>;
  progressDistribution: Array<{
    label: string;
    completedCount: number;
    participantCount: number;
  }>;
  emailDeliveryBreakdown: {
    sent: number;
    failed: number;
    pending: number;
    notInvited: number;
  };
}

function buildReportWhereClause(filters: ReportsFilterQuery): {
  whereClause: string;
  params: unknown[];
} {
  const conditions: string[] = [];
  const params: unknown[] = [];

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
  if (filters.gender) {
    params.push(filters.gender);
    conditions.push(`p.gender = $${params.length}`);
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
  if (filters.dateFrom) {
    params.push(filters.dateFrom);
    conditions.push(`p.created_at >= $${params.length}::date`);
  }
  if (filters.dateTo) {
    params.push(filters.dateTo);
    conditions.push(`p.created_at < ($${params.length}::date + INTERVAL '1 day')`);
  }

  return {
    whereClause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params
  };
}

const REPORT_BASE_FROM = `
  FROM participants p
  LEFT JOIN LATERAL (
    SELECT COUNT(*)::int AS completed_count
    FROM questionnaire_submissions qs
    JOIN questionnaires q ON q.id = qs.questionnaire_id
    WHERE qs.participant_id = p.id AND q.is_active = TRUE
  ) sub_counts ON TRUE
  LEFT JOIN LATERAL (
    SELECT el.status, el.sent_at, el.error_message
    FROM email_logs el
    WHERE el.participant_id = p.id
    ORDER BY el.created_at DESC
    LIMIT 1
  ) latest_email ON TRUE
`;

export async function queryDashboardAndReportSummary(
  filters: ReportsFilterQuery
): Promise<DashboardSummaryMetrics> {
  const { whereClause, params } = buildReportWhereClause(filters);

  const aggRes = await query<{
    total_sampled: number;
    invitations_sent: number;
    invitations_pending: number;
    emails_failed: number;
    not_invited: number;
    participants_opened: number;
    participants_started: number;
    completed_all: number;
    incomplete_participants: number;
  }>(
    `SELECT
       COUNT(*)::int AS total_sampled,
       COUNT(*) FILTER (WHERE latest_email.status = 'sent')::int AS invitations_sent,
       COUNT(*) FILTER (WHERE latest_email.status = 'pending' OR latest_email.status IS NULL)::int AS invitations_pending,
       COUNT(*) FILTER (WHERE latest_email.status = 'failed')::int AS emails_failed,
       COUNT(*) FILTER (WHERE latest_email.status IS NULL)::int AS not_invited,
       COUNT(*) FILTER (WHERE p.opened_at IS NOT NULL)::int AS participants_opened,
       COUNT(*) FILTER (WHERE p.started_at IS NOT NULL)::int AS participants_started,
       COUNT(*) FILTER (WHERE p.completed_at IS NOT NULL)::int AS completed_all,
       COUNT(*) FILTER (WHERE p.completed_at IS NULL)::int AS incomplete_participants
     ${REPORT_BASE_FROM}
     ${whereClause}`,
    params
  );

  const filteredQRes = await query<{
    sequence_number: number;
    title: string;
    completed_count: number;
  }>(
    `WITH filtered_participants AS (
       SELECT p.id
       ${REPORT_BASE_FROM}
       ${whereClause}
     )
     SELECT
       q.sequence_number,
       q.title,
       COUNT(qs.id)::int AS completed_count
     FROM questionnaires q
     LEFT JOIN questionnaire_submissions qs
       ON qs.questionnaire_id = q.id
      AND qs.participant_id IN (SELECT id FROM filtered_participants)
     WHERE q.is_active = TRUE
     GROUP BY q.id, q.sequence_number, q.title
     ORDER BY q.sequence_number ASC`,
    params
  );

  const distRes = await query<{ completed_count: number; participant_count: number }>(
    `SELECT
       COALESCE(sub_counts.completed_count, 0)::int AS completed_count,
       COUNT(*)::int AS participant_count
     ${REPORT_BASE_FROM}
     ${whereClause}
     GROUP BY COALESCE(sub_counts.completed_count, 0)
     ORDER BY completed_count ASC`,
    params
  );

  const row = aggRes.rows[0]!;
  const totalQ = filteredQRes.rows.length || 4;
  const distMap = new Map(distRes.rows.map((r) => [r.completed_count, r.participant_count]));
  const progressDistribution = [];
  for (let i = 0; i <= totalQ; i += 1) {
    progressDistribution.push({
      label: `${i} of ${totalQ} completed`,
      completedCount: i,
      participantCount: distMap.get(i) ?? 0
    });
  }

  return {
    totalSampled: row.total_sampled,
    invitationsSent: row.invitations_sent,
    invitationsPending: row.invitations_pending,
    emailsFailed: row.emails_failed,
    participantsOpened: row.participants_opened,
    participantsStarted: row.participants_started,
    completedAll: row.completed_all,
    incompleteParticipants: row.incomplete_participants,
    questionnaireCompletions: filteredQRes.rows.map((q) => ({
      sequenceNumber: q.sequence_number,
      title: q.title,
      completedCount: q.completed_count
    })),
    progressDistribution,
    emailDeliveryBreakdown: {
      sent: row.invitations_sent,
      failed: row.emails_failed,
      pending: Math.max(0, row.invitations_pending - row.not_invited),
      notInvited: row.not_invited
    }
  };
}

export interface TrackingReportRow {
  participant_code: string;
  school: string;
  programme: string;
  year_of_study: string;
  gender: string | null;
  consent_status: string;
  opened_at: Date | null;
  started_at: Date | null;
  completed_count: number;
  q1_completed_at: Date | null;
  q2_completed_at: Date | null;
  q3_completed_at: Date | null;
  q4_completed_at: Date | null;
  completed_at: Date | null;
  last_activity_at: Date | null;
  invitation_status: string;
}

export interface ContactReportRow {
  participant_code: string;
  student_number: string;
  full_name: string;
  email: string;
  phone_number: string | null;
  school: string;
  programme: string;
  year_of_study: string;
  invitation_status: string;
  last_sent_at: Date | null;
  last_error: string | null;
}

export async function queryTrackingReportRows(
  filters: ReportsFilterQuery,
  limit?: number,
  offset?: number
): Promise<{ items: TrackingReportRow[]; total: number }> {
  const { whereClause, params } = buildReportWhereClause(filters);

  const countRes = await query<{ total: number }>(
    `SELECT COUNT(*)::int AS total ${REPORT_BASE_FROM} ${whereClause}`,
    params
  );

  const limitClause =
    limit !== undefined && offset !== undefined
      ? `LIMIT $${params.length + 1} OFFSET $${params.length + 2}`
      : '';
  const queryParams =
    limit !== undefined && offset !== undefined ? [...params, limit, offset] : params;

  const itemsRes = await query<TrackingReportRow>(
    `SELECT
       p.participant_code,
       p.school,
       p.programme,
       p.year_of_study,
       p.gender,
       p.consent_status,
       p.opened_at,
       p.started_at,
       COALESCE(sub_counts.completed_count, 0)::int AS completed_count,
       MAX(qs.verified_at) FILTER (WHERE q.sequence_number = 1) AS q1_completed_at,
       MAX(qs.verified_at) FILTER (WHERE q.sequence_number = 2) AS q2_completed_at,
       MAX(qs.verified_at) FILTER (WHERE q.sequence_number = 3) AS q3_completed_at,
       MAX(qs.verified_at) FILTER (WHERE q.sequence_number = 4) AS q4_completed_at,
       p.completed_at,
       p.last_activity_at,
       COALESCE(latest_email.status, 'not_invited') AS invitation_status
     ${REPORT_BASE_FROM}
     LEFT JOIN questionnaire_submissions qs ON qs.participant_id = p.id
     LEFT JOIN questionnaires q ON q.id = qs.questionnaire_id
     ${whereClause}
     GROUP BY p.id, sub_counts.completed_count, latest_email.status
     ORDER BY p.participant_code ASC
     ${limitClause}`,
    queryParams
  );

  return {
    items: itemsRes.rows,
    total: countRes.rows[0]?.total ?? 0
  };
}

export async function queryContactReportRows(
  filters: ReportsFilterQuery
): Promise<ContactReportRow[]> {
  const { whereClause, params } = buildReportWhereClause(filters);

  const res = await query<ContactReportRow>(
    `SELECT
       p.participant_code,
       pc.student_number,
       pc.full_name,
       pc.email,
       pc.phone_number,
       p.school,
       p.programme,
       p.year_of_study,
       COALESCE(latest_email.status, 'not_invited') AS invitation_status,
       latest_email.sent_at AS last_sent_at,
       latest_email.error_message AS last_error
     ${REPORT_BASE_FROM}
     JOIN participant_contacts pc ON pc.participant_id = p.id
     ${whereClause}
     ORDER BY pc.student_number ASC`,
    params
  );

  return res.rows;
}

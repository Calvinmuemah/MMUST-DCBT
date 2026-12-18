import { query, withTransaction } from '../db/pool.js';
import type {
  CampaignLogsQuery,
  RetryFailedCampaignInput,
  TargetFilterInput
} from '../schemas/campaign.schema.js';

export interface EmailCampaignRow {
  id: string;
  name: string;
  subject: string;
  body_template: string;
  target_filter: TargetFilterInput;
  status: 'draft' | 'sending' | 'paused' | 'completed' | 'failed';
  created_by: string | null;
  started_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
  total_recipients?: number;
  sent_count?: number;
  failed_count?: number;
  pending_count?: number;
}

export interface EmailLogItemRow {
  id: string;
  campaign_id: string | null;
  participant_id: string;
  participant_code: string;
  full_name: string;
  recipient: string;
  school: string;
  programme: string;
  batch_number: number | null;
  status: 'pending' | 'sent' | 'failed' | 'skipped';
  attempt_count: number;
  provider_message_id: string | null;
  error_message: string | null;
  next_retry_at: Date | null;
  sent_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface ParticipantCollectionRow {
  batch_number: number;
  participant_count: number;
}

export async function listParticipantCollections(): Promise<ParticipantCollectionRow[]> {
  const res = await query<ParticipantCollectionRow>(
    `SELECT p.batch_number, COUNT(DISTINCT p.id)::int AS participant_count
     FROM participants p
     JOIN participant_contacts pc ON pc.participant_id = p.id
     WHERE p.batch_number IS NOT NULL
       AND p.is_active = TRUE
       AND p.consent_status <> 'withdrawn'
       AND pc.email IS NOT NULL
       AND pc.email <> ''
     GROUP BY p.batch_number
     ORDER BY p.batch_number ASC`
  );
  return res.rows;
}

export async function listCampaigns(): Promise<EmailCampaignRow[]> {
  const res = await query<EmailCampaignRow>(
    `SELECT
       c.*,
       COALESCE(stats.total_recipients, 0)::int AS total_recipients,
       COALESCE(stats.sent_count, 0)::int AS sent_count,
       COALESCE(stats.failed_count, 0)::int AS failed_count,
       COALESCE(stats.pending_count, 0)::int AS pending_count
     FROM email_campaigns c
     LEFT JOIN LATERAL (
       SELECT
         COUNT(*)::int AS total_recipients,
         COUNT(*) FILTER (WHERE el.status = 'sent')::int AS sent_count,
         COUNT(*) FILTER (WHERE el.status = 'failed')::int AS failed_count,
         COUNT(*) FILTER (WHERE el.status = 'pending')::int AS pending_count
       FROM email_logs el
       WHERE el.campaign_id = c.id
     ) stats ON TRUE
     ORDER BY c.created_at DESC`
  );
  return res.rows;
}

export async function findCampaignById(id: string): Promise<EmailCampaignRow | null> {
  const res = await query<EmailCampaignRow>(
    `SELECT
       c.*,
       COALESCE(stats.total_recipients, 0)::int AS total_recipients,
       COALESCE(stats.sent_count, 0)::int AS sent_count,
       COALESCE(stats.failed_count, 0)::int AS failed_count,
       COALESCE(stats.pending_count, 0)::int AS pending_count
     FROM email_campaigns c
     LEFT JOIN LATERAL (
       SELECT
         COUNT(*)::int AS total_recipients,
         COUNT(*) FILTER (WHERE el.status = 'sent')::int AS sent_count,
         COUNT(*) FILTER (WHERE el.status = 'failed')::int AS failed_count,
         COUNT(*) FILTER (WHERE el.status = 'pending')::int AS pending_count
       FROM email_logs el
       WHERE el.campaign_id = c.id
     ) stats ON TRUE
     WHERE c.id = $1`,
    [id]
  );
  return res.rows[0] ?? null;
}

export async function insertCampaign(input: {
  name: string;
  subject: string;
  bodyTemplate: string;
  targetFilter: TargetFilterInput;
  createdBy: string;
}): Promise<EmailCampaignRow> {
  const res = await query<EmailCampaignRow>(
    `INSERT INTO email_campaigns (name, subject, body_template, target_filter, created_by)
     VALUES ($1, $2, $3, $4::jsonb, $5)
     RETURNING *`,
    [
      input.name,
      input.subject,
      input.bodyTemplate,
      JSON.stringify(input.targetFilter),
      input.createdBy
    ]
  );
  return res.rows[0]!;
}

export async function updateDraftCampaign(
  campaignId: string,
  input: { name: string; subject: string; bodyTemplate: string; targetFilter: TargetFilterInput }
): Promise<EmailCampaignRow | null> {
  const res = await query<EmailCampaignRow>(
    `UPDATE email_campaigns c
     SET name = $2, subject = $3, body_template = $4,
         target_filter = $5::jsonb, updated_at = NOW()
     WHERE c.id = $1 AND c.status = 'draft'
       AND NOT EXISTS (SELECT 1 FROM email_logs el WHERE el.campaign_id = c.id)
     RETURNING c.*`,
    [campaignId, input.name, input.subject, input.bodyTemplate, JSON.stringify(input.targetFilter)]
  );
  return res.rows[0] ?? null;
}

export async function deleteUnusedDraftCampaign(campaignId: string): Promise<boolean> {
  const res = await query(
    `DELETE FROM email_campaigns c
     WHERE c.id = $1 AND c.status = 'draft'
       AND NOT EXISTS (SELECT 1 FROM email_logs el WHERE el.campaign_id = c.id)`,
    [campaignId]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function updateCampaignTargetFilter(
  campaignId: string,
  targetFilter: TargetFilterInput
): Promise<void> {
  await query(
    `UPDATE email_campaigns SET target_filter = $2::jsonb, updated_at = NOW()
     WHERE id = $1`,
    [campaignId, JSON.stringify(targetFilter)]
  );
}

export async function updateCampaignStatus(
  campaignId: string,
  status: EmailCampaignRow['status'],
  timestamps?: { markStarted?: boolean; markCompleted?: boolean }
): Promise<EmailCampaignRow | null> {
  const res = await query<EmailCampaignRow>(
    `UPDATE email_campaigns
     SET status = $2,
         started_at = CASE WHEN $3 THEN COALESCE(started_at, NOW()) ELSE started_at END,
         completed_at = CASE WHEN $4 THEN NOW() ELSE completed_at END,
         updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [
      campaignId,
      status,
      Boolean(timestamps?.markStarted),
      Boolean(timestamps?.markCompleted)
    ]
  );
  return res.rows[0] ?? null;
}

// Portal access is recorded at email entry. Starting means consent was given.
function progressCondition(status: TargetFilterInput['progressStatus']): string | null {
  switch (status) {
    case 'not_started':
      return `p.consent_status = 'pending' AND p.opened_at IS NULL AND p.started_at IS NULL AND p.completed_at IS NULL`;
    case 'opened':
      return `p.consent_status = 'pending' AND p.opened_at IS NOT NULL AND p.started_at IS NULL AND p.completed_at IS NULL`;
    case 'started':
      return `p.consent_status = 'consented' AND p.started_at IS NOT NULL AND p.completed_at IS NULL`;
    case 'completed':
      return `p.consent_status = 'consented' AND p.completed_at IS NOT NULL`;
    case 'incomplete':
      return `p.consent_status IN ('pending', 'consented') AND p.completed_at IS NULL`;
    default:
      return null;
  }
}

export async function enqueueCampaignRecipients(
  campaignId: string,
  filter: TargetFilterInput
): Promise<number> {
  const conditions: string[] = [
    `p.is_active = TRUE`,
    `p.consent_status <> 'withdrawn'`,
    `pc.email IS NOT NULL`,
    `pc.email <> ''`
  ];
  const params: unknown[] = [campaignId];

  if (filter.school) {
    params.push(filter.school);
    conditions.push(`p.school = $${params.length}`);
  }
  if (filter.programme) {
    params.push(filter.programme);
    conditions.push(`p.programme = $${params.length}`);
  }
  if (filter.yearOfStudy) {
    params.push(filter.yearOfStudy);
    conditions.push(`p.year_of_study = $${params.length}`);
  }
  if (filter.batchNumber) {
    params.push(filter.batchNumber);
    conditions.push(`p.batch_number = $${params.length}`);
  }
  if (filter.batchNumbers?.length) {
    params.push(filter.batchNumbers);
    conditions.push(`p.batch_number = ANY($${params.length}::int[])`);
  }
  if (filter.onlyUninvited) {
    conditions.push(
      `NOT EXISTS (SELECT 1 FROM email_logs prev WHERE prev.participant_id = p.id AND prev.status = 'sent')`
    );
  }
  if (filter.onlyIncomplete) {
    conditions.push(`p.completed_at IS NULL`);
  }
  if (filter.messageType === 'thanks') {
    conditions.push(`NOT EXISTS (
      SELECT 1 FROM email_logs prev
      JOIN email_campaigns previous_campaign ON previous_campaign.id = prev.campaign_id
      WHERE prev.participant_id = p.id
        AND prev.status IN ('sent', 'pending')
        AND previous_campaign.target_filter->>'messageType' = 'thanks'
    )`);
  }
  const progress = progressCondition(filter.progressStatus);
  if (progress) conditions.push(`(${progress})`);

  const sql = `INSERT INTO email_logs (campaign_id, participant_id, recipient, status)
     SELECT $1, p.id, pc.email, 'pending'
     FROM participants p
     JOIN participant_contacts pc ON pc.participant_id = p.id
     WHERE ${conditions.join(' AND ')}
     ON CONFLICT (campaign_id, participant_id) WHERE campaign_id IS NOT NULL DO NOTHING`;
  // Serialize thank-you campaign queues so simultaneous starts cannot reserve the same recipients.
  const res = filter.messageType === 'thanks'
    ? await withTransaction(async (client) => {
        await client.query("SELECT pg_advisory_xact_lock(hashtext('thank-you-campaign-queue'))");
        return client.query(sql, params);
      })
    : await query(sql, params);

  return res.rowCount ?? 0;
}

// Participants can change status while a campaign waits for its daily quota.
export async function skipRecipientsWithChangedProgress(
  campaignId: string,
  filter: TargetFilterInput
): Promise<void> {
  const progress = progressCondition(filter.progressStatus);
  if (progress) await query(
    `UPDATE email_logs el
     SET status = 'skipped', error_message = 'Participant no longer matches the selected progress status',
         updated_at = NOW()
     FROM participants p
     WHERE el.campaign_id = $1 AND el.status = 'pending' AND p.id = el.participant_id
       AND (NOT (${progress}) OR NOT p.is_active OR p.consent_status IN ('declined', 'withdrawn'))`,
    [campaignId]
  );
  if (filter.messageType === 'thanks') {
    // A failed email may have been retried after another campaign was started.
    await query(
      `UPDATE email_logs el
       SET status = 'skipped', error_message = 'Thank-you email already sent or queued',
           updated_at = NOW()
       WHERE el.campaign_id = $1 AND el.status = 'pending'
         AND EXISTS (
           SELECT 1 FROM email_logs prev
           JOIN email_campaigns previous_campaign ON previous_campaign.id = prev.campaign_id
           WHERE prev.participant_id = el.participant_id AND prev.id <> el.id
             AND previous_campaign.target_filter->>'messageType' = 'thanks'
             AND (prev.status = 'sent' OR
               (prev.status = 'pending' AND (prev.created_at, prev.id) < (el.created_at, el.id)))
         )`,
      [campaignId]
    );
  }
}

export async function countSentEmailsLast24Hours(): Promise<number> {
  const res = await query<{ count: number }>(
    `SELECT COUNT(*)::int AS count
     FROM email_logs
     WHERE status = 'sent' AND sent_at >= NOW() - INTERVAL '24 hours'`
  );
  return res.rows[0]?.count ?? 0;
}

export async function fetchPendingCampaignBatch(
  campaignId: string,
  limit: number
): Promise<EmailLogItemRow[]> {
  const res = await query<EmailLogItemRow>(
    `SELECT el.id, el.campaign_id, el.participant_id, p.participant_code,
            pc.full_name, el.recipient, p.school, p.programme,
            el.status, el.attempt_count, el.provider_message_id, el.error_message,
            el.next_retry_at, el.sent_at, el.created_at, el.updated_at
     FROM email_logs el
     JOIN participants p ON p.id = el.participant_id
     JOIN participant_contacts pc ON pc.participant_id = p.id
     WHERE el.campaign_id = $1
       AND el.status = 'pending'
       AND (el.next_retry_at IS NULL OR el.next_retry_at <= NOW())
     ORDER BY el.created_at ASC
     LIMIT $2`,
    [campaignId, limit]
  );
  return res.rows;
}

export async function markEmailLogSent(
  logId: string,
  providerMessageId: string
): Promise<void> {
  await query(
    `UPDATE email_logs
     SET status = 'sent',
         attempt_count = attempt_count + 1,
         provider_message_id = $2,
         error_message = NULL,
         next_retry_at = NULL,
         sent_at = NOW(),
         updated_at = NOW()
     WHERE id = $1`,
    [logId, providerMessageId]
  );
}

export async function markEmailLogFailure(
  logId: string,
  errorMessage: string,
  willRetry: boolean,
  nextRetryDelaySeconds: number
): Promise<void> {
  await query(
    `UPDATE email_logs
     SET status = CASE WHEN $3 THEN 'pending' ELSE 'failed' END,
         attempt_count = attempt_count + 1,
         error_message = $2,
         next_retry_at = CASE WHEN $3 THEN NOW() + ($4 || ' seconds')::interval ELSE NULL END,
         updated_at = NOW()
     WHERE id = $1`,
    [logId, errorMessage.slice(0, 1000), willRetry, String(nextRetryDelaySeconds)]
  );
}

export async function resetFailedLogsForRetry(
  campaignId: string,
  filter: RetryFailedCampaignInput = {}
): Promise<number> {
  const params: unknown[] = [campaignId];
  let extraCondition = '';
  if (filter.logIds?.length) {
    params.push(filter.logIds);
    extraCondition = ` AND id = ANY($${params.length}::uuid[])`;
  } else if (filter.batchNumbers?.length) {
    params.push(filter.batchNumbers);
    extraCondition = ` AND EXISTS (
      SELECT 1 FROM participants p
      WHERE p.id = email_logs.participant_id
        AND p.batch_number = ANY($${params.length}::int[])
    )`;
  }

  const res = await query(
    `UPDATE email_logs
     SET status = 'pending',
         attempt_count = 0,
         next_retry_at = NULL,
         error_message = NULL,
         updated_at = NOW()
     WHERE campaign_id = $1 AND status = 'failed'${extraCondition}`,
    params
  );
  return res.rowCount ?? 0;
}

export async function listCampaignLogs(
  campaignId: string,
  q: CampaignLogsQuery
): Promise<{ items: EmailLogItemRow[]; total: number }> {
  const conditions: string[] = ['el.campaign_id = $1'];
  const params: unknown[] = [campaignId];

  if (q.status) {
    params.push(q.status);
    conditions.push(`el.status = $${params.length}`);
  }
  if (q.batchNumber) {
    params.push(q.batchNumber);
    conditions.push(`p.batch_number = $${params.length}`);
  }

  const where = `WHERE ${conditions.join(' AND ')}`;
  const countRes = await query<{ total: number }>(
    `SELECT COUNT(*)::int AS total
     FROM email_logs el
     JOIN participants p ON p.id = el.participant_id ${where}`,
    params
  );

  const offset = (q.page - 1) * q.pageSize;
  const itemsRes = await query<EmailLogItemRow>(
    `SELECT el.id, el.campaign_id, el.participant_id, p.participant_code,
            pc.full_name, el.recipient, p.school, p.programme, p.batch_number,
            el.status, el.attempt_count, el.provider_message_id, el.error_message,
            el.next_retry_at, el.sent_at, el.created_at, el.updated_at
     FROM email_logs el
     JOIN participants p ON p.id = el.participant_id
     LEFT JOIN participant_contacts pc ON pc.participant_id = p.id
     ${where}
     ORDER BY el.updated_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, q.pageSize, offset]
  );

  return {
    items: itemsRes.rows,
    total: countRes.rows[0]?.total ?? 0
  };
}

export async function insertSingleEmailLog(input: {
  participantId: string;
  recipient: string;
  status: 'sent' | 'failed';
  providerMessageId?: string | null;
  errorMessage?: string | null;
}): Promise<void> {
  await query(
    `INSERT INTO email_logs (
       campaign_id, participant_id, recipient, status, attempt_count,
       provider_message_id, error_message, sent_at
     ) VALUES (
       NULL, $1, $2, $3, 1, $4, $5, CASE WHEN $3 = 'sent' THEN NOW() ELSE NULL END
     )`,
    [
      input.participantId,
      input.recipient,
      input.status,
      input.providerMessageId ?? null,
      input.errorMessage ?? null
    ]
  );
}

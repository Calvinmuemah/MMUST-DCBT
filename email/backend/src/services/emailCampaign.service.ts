import { getEnv } from '../config/env.js';
import { query, withTransaction } from '../db/pool.js';
import { getEmailProvider } from '../integrations/email/index.js';
import {
  DEFAULT_INVITATION_TEMPLATE,
  renderInvitationEmail
} from '../integrations/email/templates.js';
import {
  countSentEmailsLast24Hours,
  deleteUnusedDraftCampaign,
  EmailCampaignRow,
  EmailLogItemRow,
  enqueueCampaignRecipients,
  fetchPendingCampaignBatch,
  findCampaignById,
  insertCampaign,
  listParticipantCollections,
  insertSingleEmailLog,
  listCampaignLogs,
  listCampaigns,
  markEmailLogFailure,
  markEmailLogSent,
  resetFailedLogsForRetry,
  skipRecipientsWithChangedProgress,
  updateCampaignTargetFilter,
  updateDraftCampaign,
  updateCampaignStatus
} from '../queries/campaigns.queries.js';
import {
  getParticipantDetailById,
  rotateParticipantTokenHash
} from '../queries/participants.queries.js';
import { getPortalSettingsRow } from '../queries/settings.queries.js';
import type {
  CampaignLogsQuery,
  CreateCampaignInput,
  RetryFailedCampaignInput,
  StartCampaignInput
} from '../schemas/campaign.schema.js';
import { generateAccessToken, hashAccessToken } from '../utils/crypto.js';
import { AppError, BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { recordAudit } from './audit.service.js';

const activeWorkers = new Set<string>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function getAllCampaigns(): Promise<EmailCampaignRow[]> {
  return listCampaigns();
}

export async function getParticipantCollections() {
  return listParticipantCollections();
}

export async function createEmailCampaign(
  input: CreateCampaignInput,
  adminId: string,
  ipAddress?: string
): Promise<EmailCampaignRow> {
  const created = await insertCampaign({
    name: input.name,
    subject: input.subject,
    bodyTemplate: input.bodyTemplate,
    targetFilter: input.targetFilter,
    createdBy: adminId
  });

  await recordAudit({
    adminId,
    action: 'EMAIL_CAMPAIGN_CREATED',
    entityType: 'email_campaign',
    entityId: created.id,
    metadata: { name: created.name, targetFilter: input.targetFilter },
    ipAddress: ipAddress ?? null
  });

  return created;
}

export async function editEmailCampaign(
  campaignId: string,
  input: CreateCampaignInput,
  adminId: string,
  ipAddress?: string
): Promise<EmailCampaignRow> {
  const campaign = await findCampaignById(campaignId);
  if (!campaign) throw new NotFoundError('Email campaign not found');
  if (campaign.status !== 'draft' || (campaign.total_recipients ?? 0) > 0) {
    throw new ConflictError('Only unsent draft campaigns can be edited');
  }
  const updated = await updateDraftCampaign(campaignId, {
    name: input.name,
    subject: input.subject,
    bodyTemplate: input.bodyTemplate,
    targetFilter: input.targetFilter
  });
  if (!updated) throw new ConflictError('This campaign can no longer be edited');
  await recordAudit({
    adminId,
    action: 'EMAIL_CAMPAIGN_UPDATED',
    entityType: 'email_campaign',
    entityId: campaignId,
    metadata: { name: input.name, targetFilter: input.targetFilter },
    ipAddress: ipAddress ?? null
  });
  return updated;
}

export async function deleteEmailCampaign(
  campaignId: string,
  adminId: string,
  ipAddress?: string
): Promise<void> {
  const campaign = await findCampaignById(campaignId);
  if (!campaign) throw new NotFoundError('Email campaign not found');
  if (campaign.status !== 'draft' || (campaign.total_recipients ?? 0) > 0) {
    throw new ConflictError('Only unsent draft campaigns can be deleted');
  }
  if (!(await deleteUnusedDraftCampaign(campaignId))) {
    throw new ConflictError('This campaign can no longer be deleted');
  }
  await recordAudit({
    adminId,
    action: 'EMAIL_CAMPAIGN_DELETED',
    entityType: 'email_campaign',
    entityId: campaignId,
    metadata: { name: campaign.name },
    ipAddress: ipAddress ?? null
  });
}

export async function previewCampaignEmail(campaignId: string) {
  const campaign = await findCampaignById(campaignId);
  if (!campaign) {
    throw new NotFoundError('Email campaign not found');
  }

  const settings = await getPortalSettingsRow();
  const env = getEnv();
  const sampleLink = `${env.PUBLIC_PORTAL_URL.replace(/\/$/, '')}/`;

  return renderInvitationEmail(campaign.subject, campaign.body_template, {
    fullName: 'Sample Student (Preview)',
    participantCode: 'MMUST-7KQ9P2',
    invitationLink: sampleLink,
    school: 'School of Public Health',
    programme: 'BSc Community Health',
    researchContactEmail: settings?.research_contact_email ?? 'research-contact@example.com',
    researchInstitution:
      settings?.research_institution ?? 'Masinde Muliro University of Science and Technology (MMUST)'
  });
}

export async function sendCampaignTestEmail(
  campaignId: string,
  recipientEmail: string,
  adminId: string,
  ipAddress?: string
): Promise<{ messageId: string }> {
  const campaign = await findCampaignById(campaignId);
  if (!campaign) {
    throw new NotFoundError('Email campaign not found');
  }

  const settings = await getPortalSettingsRow();
  const env = getEnv();
  const sampleLink = `${env.PUBLIC_PORTAL_URL.replace(/\/$/, '')}/`;

  const rendered = renderInvitationEmail(`[TEST] ${campaign.subject}`, campaign.body_template, {
    fullName: 'Test Recipient',
    participantCode: 'MMUST-TEST00',
    invitationLink: sampleLink,
    school: 'Test School',
    programme: 'Test Programme',
    researchContactEmail: settings?.research_contact_email ?? 'research-contact@example.com',
    researchInstitution:
      settings?.research_institution ?? 'Masinde Muliro University of Science and Technology (MMUST)'
  });

  const provider = getEmailProvider();
  let result: { messageId: string };
  try {
    result = await provider.sendEmail({
      to: recipientEmail,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html
    });
  } catch (err) {
    const providerError = err instanceof Error ? err.message : String(err);
    const apiKey = getEnv().SENDY_API_KEY;
    const diagnosticMessage = providerError
      .replace(apiKey ? new RegExp(apiKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g') : /$^/, '[REDACTED]')
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]');
    logger.warn('Test email provider failed', {
      provider: provider.providerName,
      error: diagnosticMessage
    });
    throw new AppError(
      502,
      'EMAIL_DELIVERY_FAILED',
      `Failed to send test email via ${provider.providerName}: ${providerError}`
    );
  }

  await recordAudit({
    adminId,
    action: 'EMAIL_CAMPAIGN_TEST_SENT',
    entityType: 'email_campaign',
    entityId: campaignId,
    metadata: { recipientEmail, messageId: result.messageId },
    ipAddress: ipAddress ?? null
  });

  return result;
}

async function dispatchSingleLogItem(
  campaign: EmailCampaignRow,
  item: EmailLogItemRow,
  settings: { research_contact_email: string; research_institution: string }
): Promise<boolean> {
  const env = getEnv();
  const rawToken = generateAccessToken();
  const tokenHash = hashAccessToken(rawToken);

  await withTransaction(async (client) => {
    await rotateParticipantTokenHash(client, item.participant_id, tokenHash);
  });

  const portalBase = env.PUBLIC_PORTAL_URL.replace(/\/$/, '');
  const invitationLink = `${portalBase}/`;

  const rendered = renderInvitationEmail(campaign.subject, campaign.body_template, {
    fullName: item.full_name,
    participantCode: item.participant_code,
    invitationLink,
    school: item.school,
    programme: item.programme,
    researchContactEmail: settings.research_contact_email,
    researchInstitution: settings.research_institution
  });

  try {
    const provider = getEmailProvider();
    const res = await provider.sendEmail({
      to: item.recipient,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      idempotencyKey: `campaign-email-${item.id}`
    });
    await markEmailLogSent(item.id, res.messageId);
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const nextAttemptNumber = item.attempt_count + 1;
    const willRetry = nextAttemptNumber <= env.EMAIL_MAX_RETRIES;
    const backoffSeconds = Math.min(3600, Math.pow(2, nextAttemptNumber) * 15);
    await markEmailLogFailure(item.id, msg, willRetry, backoffSeconds);
    logger.warn('Failed to send invitation email', {
      campaignId: campaign.id,
      participantCode: item.participant_code,
      attempt: nextAttemptNumber,
      willRetry,
      error: msg
    });
    return false;
  }
}

export async function processCampaignBatchOnce(campaignId: string): Promise<{
  processed: number;
  sent: number;
  failed: number;
  status: EmailCampaignRow['status'];
}> {
  const env = getEnv();
  const campaign = await findCampaignById(campaignId);
  if (!campaign) {
    throw new NotFoundError('Email campaign not found');
  }
  if (campaign.status !== 'sending') {
    return { processed: 0, sent: 0, failed: 0, status: campaign.status };
  }

  const sentToday = await countSentEmailsLast24Hours();
  if (sentToday >= env.EMAIL_DAILY_LIMIT) {
    await updateCampaignStatus(campaignId, 'paused');
    logger.warn('Daily email limit reached; pausing campaign', {
      campaignId,
      sentToday,
      dailyLimit: env.EMAIL_DAILY_LIMIT
    });
    return { processed: 0, sent: 0, failed: 0, status: 'paused' };
  }

  const remainingDailyQuota = env.EMAIL_DAILY_LIMIT - sentToday;
  const batchLimit = Math.min(env.EMAIL_BATCH_SIZE, remainingDailyQuota);
  await skipRecipientsWithChangedProgress(campaignId, campaign.target_filter);
  const batch = await fetchPendingCampaignBatch(campaignId, batchLimit);

  if (batch.length === 0) {
    // Check if any pending rows are simply waiting for retry_at or if all are done
    const refreshed = await findCampaignById(campaignId);
    if (refreshed && (refreshed.pending_count ?? 0) === 0) {
      const finalStatus =
        (refreshed.sent_count ?? 0) === 0 && (refreshed.failed_count ?? 0) > 0
          ? 'failed'
          : 'completed';
      await updateCampaignStatus(campaignId, finalStatus, { markCompleted: true });
      return { processed: 0, sent: 0, failed: 0, status: finalStatus };
    }
    return { processed: 0, sent: 0, failed: 0, status: 'sending' };
  }

  const settingsRow = await getPortalSettingsRow();
  const settings = {
    research_contact_email: settingsRow?.research_contact_email ?? 'research-contact@example.com',
    research_institution:
      settingsRow?.research_institution ?? 'Masinde Muliro University of Science and Technology (MMUST)'
  };

  let sent = 0;
  let failed = 0;
  for (const item of batch) {
    const latestCampaign = await findCampaignById(campaignId);
    if (!latestCampaign || latestCampaign.status !== 'sending') {
      break;
    }
    const ok = await dispatchSingleLogItem(latestCampaign, item, settings);
    if (ok) sent += 1;
    else failed += 1;
  }

  const after = await findCampaignById(campaignId);
  if (after && after.status === 'sending' && (after.pending_count ?? 0) === 0) {
    const finalStatus =
      (after.sent_count ?? 0) === 0 && (after.failed_count ?? 0) > 0 ? 'failed' : 'completed';
    await updateCampaignStatus(campaignId, finalStatus, { markCompleted: true });
    return { processed: sent + failed, sent, failed, status: finalStatus };
  }

  return {
    processed: sent + failed,
    sent,
    failed,
    status: after?.status ?? 'sending'
  };
}

function scheduleBackgroundWorker(campaignId: string): void {
  if (getEnv().NODE_ENV === 'test') {
    return;
  }
  if (activeWorkers.has(campaignId)) {
    return;
  }
  activeWorkers.add(campaignId);

  (async () => {
    try {
      const env = getEnv();
      while (true) {
        const res = await processCampaignBatchOnce(campaignId);
        if (res.status !== 'sending') {
          break;
        }
        // If no ready items right now (waiting for backoff), wait 5s; otherwise batch delay
        const waitMs = res.processed === 0 ? 5000 : env.EMAIL_BATCH_DELAY_MS;
        await sleep(Math.max(250, waitMs));
      }
    } catch (err) {
      logger.error('Background email campaign worker error', {
        campaignId,
        error: err instanceof Error ? err.message : String(err)
      });
    } finally {
      activeWorkers.delete(campaignId);
    }
  })();
}

export async function startCampaign(
  campaignId: string,
  adminId: string,
  ipAddress?: string,
  selection: StartCampaignInput = {}
) {
  const campaign = await findCampaignById(campaignId);
  if (!campaign) {
    throw new NotFoundError('Email campaign not found');
  }
  if (campaign.status === 'sending') {
    throw new ConflictError('Campaign is already sending');
  }
  if (campaign.status === 'completed') {
    throw new ConflictError('Completed campaigns cannot be restarted');
  }

  let targetFilter = campaign.target_filter;
  if (selection.allCollections) {
    targetFilter = { ...targetFilter };
    delete targetFilter.batchNumber;
    delete targetFilter.batchNumbers;
  } else if (selection.batchNumbers !== undefined) {
    const batchNumbers = [...new Set(selection.batchNumbers)];
    if (batchNumbers.length === 0) {
      throw new BadRequestError('Choose at least one collection or select all collections');
    }
    targetFilter = { ...targetFilter, batchNumbers };
    delete targetFilter.batchNumber;
  }

  if (targetFilter !== campaign.target_filter) {
    await updateCampaignTargetFilter(campaignId, targetFilter);
  }

  const enqueuedCount = await enqueueCampaignRecipients(campaignId, targetFilter);
  const existingCount = campaign.total_recipients ?? 0;

  if (enqueuedCount === 0 && existingCount === 0) {
    throw new BadRequestError(targetFilter.messageType === 'thanks'
      ? 'No eligible participants remain for this thank-you campaign. Previously sent or queued thank-you emails are skipped.'
      : 'No eligible participants matched the campaign filters');
  }

  await updateCampaignStatus(campaignId, 'sending', { markStarted: true });

  await recordAudit({
    adminId,
    action: 'EMAIL_CAMPAIGN_STARTED',
    entityType: 'email_campaign',
    entityId: campaignId,
    metadata: { enqueuedCount, targetFilter },
    ipAddress: ipAddress ?? null
  });

  scheduleBackgroundWorker(campaignId);

  const updated = await findCampaignById(campaignId);
  return { campaign: updated!, enqueuedCount };
}

export async function pauseCampaign(
  campaignId: string,
  adminId: string,
  ipAddress?: string
): Promise<EmailCampaignRow> {
  const campaign = await findCampaignById(campaignId);
  if (!campaign) {
    throw new NotFoundError('Email campaign not found');
  }
  if (campaign.status !== 'sending') {
    throw new ConflictError('Only sending campaigns can be paused');
  }

  await updateCampaignStatus(campaignId, 'paused');
  await recordAudit({
    adminId,
    action: 'EMAIL_CAMPAIGN_PAUSED',
    entityType: 'email_campaign',
    entityId: campaignId,
    ipAddress: ipAddress ?? null
  });

  return (await findCampaignById(campaignId))!;
}

export async function resumeCampaign(
  campaignId: string,
  adminId: string,
  ipAddress?: string
): Promise<EmailCampaignRow> {
  const campaign = await findCampaignById(campaignId);
  if (!campaign) {
    throw new NotFoundError('Email campaign not found');
  }
  if (campaign.status !== 'paused' && campaign.status !== 'failed') {
    throw new ConflictError('Only paused or failed campaigns can be resumed');
  }

  await updateCampaignStatus(campaignId, 'sending');
  await recordAudit({
    adminId,
    action: 'EMAIL_CAMPAIGN_RESUMED',
    entityType: 'email_campaign',
    entityId: campaignId,
    ipAddress: ipAddress ?? null
  });

  scheduleBackgroundWorker(campaignId);
  return (await findCampaignById(campaignId))!;
}

export async function retryFailedCampaignEmails(
  campaignId: string,
  adminId: string,
  ipAddress?: string,
  filter: RetryFailedCampaignInput = {}
): Promise<{ resetCount: number; campaign: EmailCampaignRow }> {
  const campaign = await findCampaignById(campaignId);
  if (!campaign) {
    throw new NotFoundError('Email campaign not found');
  }
  if (campaign.status === 'sending') {
    throw new ConflictError('Pause the campaign before retrying failed emails');
  }

  const resetCount = await resetFailedLogsForRetry(campaignId, filter);
  if (resetCount === 0) {
    throw new BadRequestError('No failed email logs to retry for this campaign');
  }

  await updateCampaignStatus(campaignId, 'sending');
  await recordAudit({
    adminId,
    action: 'EMAIL_CAMPAIGN_RETRY_FAILED',
    entityType: 'email_campaign',
    entityId: campaignId,
    metadata: { resetCount, batchNumbers: filter.batchNumbers, logIds: filter.logIds },
    ipAddress: ipAddress ?? null
  });

  scheduleBackgroundWorker(campaignId);
  return { resetCount, campaign: (await findCampaignById(campaignId))! };
}

export async function getCampaignLogs(campaignId: string, q: CampaignLogsQuery) {
  const campaign = await findCampaignById(campaignId);
  if (!campaign) {
    throw new NotFoundError('Email campaign not found');
  }
  const { items, total } = await listCampaignLogs(campaignId, q);
  return {
    campaign,
    items,
    pagination: {
      page: q.page,
      pageSize: q.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / q.pageSize))
    }
  };
}

export async function resendSingleParticipantInvitation(
  participantId: string,
  adminId: string,
  ipAddress?: string
): Promise<{ status: 'sent' | 'failed'; messageId?: string; error?: string }> {
  const detail = await getParticipantDetailById(participantId, true);
  if (!detail) {
    throw new NotFoundError('Participant not found');
  }
  const p = detail.participant;
  if (!p.is_active || p.consent_status === 'withdrawn') {
    throw new ConflictError('Cannot send invitation to inactive or withdrawn participant');
  }
  if (!p.email || !p.full_name) {
    throw new BadRequestError('Participant contact information is missing');
  }

  const env = getEnv();
  const sentToday = await countSentEmailsLast24Hours();
  if (sentToday >= env.EMAIL_DAILY_LIMIT) {
    throw new ConflictError('Daily email sending limit has been reached');
  }

  const rawToken = generateAccessToken();
  const tokenHash = hashAccessToken(rawToken);
  await withTransaction(async (client) => {
    await rotateParticipantTokenHash(client, participantId, tokenHash);
  });

  const settings = await getPortalSettingsRow();
  const invitationLink = `${env.PUBLIC_PORTAL_URL.replace(/\/$/, '')}/`;

  const rendered = renderInvitationEmail(
    'Invitation — MMUST DCBT Research Portal',
    DEFAULT_INVITATION_TEMPLATE,
    {
      fullName: p.full_name,
      participantCode: p.participant_code,
      invitationLink,
      school: p.school,
      programme: p.programme,
      researchContactEmail: settings?.research_contact_email ?? 'research-contact@example.com',
      researchInstitution:
        settings?.research_institution ?? 'Masinde Muliro University of Science and Technology (MMUST)'
    }
  );

  try {
    const provider = getEmailProvider();
    const res = await provider.sendEmail({
      to: p.email,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html
    });

    await insertSingleEmailLog({
      participantId,
      recipient: p.email,
      status: 'sent',
      providerMessageId: res.messageId
    });

    await recordAudit({
      adminId,
      action: 'PARTICIPANT_INVITATION_RESENT',
      entityType: 'participant',
      entityId: participantId,
      metadata: { messageId: res.messageId },
      ipAddress: ipAddress ?? null
    });

    return { status: 'sent', messageId: res.messageId };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    await insertSingleEmailLog({
      participantId,
      recipient: p.email,
      status: 'failed',
      errorMessage: errorMsg
    });
    return { status: 'failed', error: errorMsg };
  }
}

export async function verifyEmailProviderStatus() {
  const provider = getEmailProvider();
  const check = await provider.verifyConfiguration();
  const env = getEnv();
  const sentToday = await countSentEmailsLast24Hours();
  return {
    provider: provider.providerName,
    configured: check.ok,
    message: check.message,
    dailyLimit: env.EMAIL_DAILY_LIMIT,
    sentLast24h: sentToday,
    batchSize: env.EMAIL_BATCH_SIZE
  };
}

// Re-export query helper for clean testing
export async function resetStuckCampaignsOnBoot(): Promise<void> {
  // On server restart, pause any interrupted 'sending' campaigns so admins can safely resume
  await query(
    `UPDATE email_campaigns SET status = 'paused', updated_at = NOW() WHERE status = 'sending'`
  );
}

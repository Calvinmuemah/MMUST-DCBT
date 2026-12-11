import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closePool, query } from '../db/pool.js';
import type { EmailMessage, EmailProvider } from '../integrations/email/EmailProvider.js';
import { setEmailProviderForTests } from '../integrations/email/index.js';
import { processCampaignBatchOnce } from '../services/emailCampaign.service.js';
import { hashAccessToken } from '../utils/crypto.js';
import { buildSignedWebhookRequest, loginTestAdmin, resetTestDatabase } from './helpers.js';

const app = createApp();

describe('Email Campaigns, Failure Retries, and Reporting Calculations', () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterEach(() => {
    setEmailProviderForTests(null);
  });

  afterAll(async () => {
    await closePool();
  });

  it('sends individual unique invitation links, records failures, retries failed emails, and updates dashboard/reports', async () => {
    const { agent, csrfToken } = await loginTestAdmin(app);

    // Create 2 synthetic participants
    const p1Res = await agent
      .post('/api/admin/participants')
      .set('X-CSRF-Token', csrfToken)
      .send({
        studentNumber: 'SYN-EM-1',
        fullName: 'Email Test One',
        email: 'email1@example.com',
        school: 'SCI',
        programme: 'CS',
        yearOfStudy: '1'
      });
    const p2Res = await agent
      .post('/api/admin/participants')
      .set('X-CSRF-Token', csrfToken)
      .send({
        studentNumber: 'SYN-EM-2',
        fullName: 'Email Test Two',
        email: 'email2@example.com',
        school: 'SEDU',
        programme: 'BEd',
        yearOfStudy: '2'
      });

    const p1Code = p1Res.body.data.participantCode as string;

    // Configure an injectable test EmailProvider that fails for email2@example.com on first attempt
    const sentMessages: EmailMessage[] = [];
    let failEmail2 = true;
    const testProvider: EmailProvider = {
      providerName: 'smtp',
      async sendEmail(msg: EmailMessage) {
        if (failEmail2 && msg.to === 'email2@example.com') {
          throw new Error('Simulated transient SMTP 421 failure');
        }
        sentMessages.push(msg);
        return { messageId: `msg-${sentMessages.length}` };
      },
      async verifyConfiguration() {
        return { ok: true, message: 'Test transport ready' };
      }
    };
    setEmailProviderForTests(testProvider);

    // Create campaign
    const campRes = await agent
      .post('/api/admin/email-campaigns')
      .set('X-CSRF-Token', csrfToken)
      .send({
        name: 'Test Wave 1',
        subject: 'Study Invitation for {{full_name}}',
        bodyTemplate:
          'Hello {{full_name}}, link: {{invitation_link}} code: {{participant_code}} contact: {{research_contact_email}}',
        targetFilter: { onlyUninvited: true }
      });
    expect(campRes.status).toBe(201);
    const campaignId = campRes.body.data.id as string;

    // Preview & test email
    const previewRes = await agent.get(`/api/admin/email-campaigns/${campaignId}/preview`);
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.html).toContain('MMUST-7KQ9P2');

    const testEmailRes = await agent
      .post(`/api/admin/email-campaigns/${campaignId}/test`)
      .set('X-CSRF-Token', csrfToken)
      .send({ recipientEmail: 'pi-review@example.com' });
    expect(testEmailRes.status).toBe(200);
    expect(sentMessages.some((m) => m.to === 'pi-review@example.com')).toBe(true);

    // Start campaign (enqueues 2 participants)
    const startRes = await agent
      .post(`/api/admin/email-campaigns/${campaignId}/start`)
      .set('X-CSRF-Token', csrfToken);
    expect(startRes.status).toBe(200);
    expect(startRes.body.data.enqueuedCount).toBe(2);

    // Run batch processor synchronously in test mode
    await processCampaignBatchOnce(campaignId);

    // Exhaust retries for email2 so it transitions to 'failed'
    await query(`UPDATE email_logs SET attempt_count = 3, next_retry_at = NULL WHERE recipient = 'email2@example.com'`);
    await processCampaignBatchOnce(campaignId);

    const logsRes = await agent.get(`/api/admin/email-campaigns/${campaignId}/logs`);
    expect(logsRes.status).toBe(200);
    const logs = logsRes.body.data.items as Array<{
      recipient: string;
      status: string;
      error_message: string | null;
    }>;
    const log1 = logs.find((l) => l.recipient === 'email1@example.com');
    const log2 = logs.find((l) => l.recipient === 'email2@example.com');
    expect(log1?.status).toBe('sent');
    expect(log2?.status).toBe('failed');
    expect(log2?.error_message).toContain('Simulated transient SMTP 421 failure');

    // Sent email contains the shared portal URL; participant enters their email to access their hashed token session
    const p1Email = sentMessages.find((m) => m.to === 'email1@example.com')!;
    expect(p1Email.text).toContain('http://localhost:5173/');

    const supertest = (await import('supertest')).default;
    const accessRes = await supertest(app)
      .post('/api/participant/access-by-email')
      .send({ email: 'email1@example.com' });
    expect(accessRes.status).toBe(200);
    const p1RawToken = accessRes.body.data.token as string;
    const dbP1 = await query<{ access_token_hash: string }>(
      'SELECT access_token_hash FROM participants WHERE id = $1',
      [p1Res.body.data.id]
    );
    expect(dbP1.rows[0]!.access_token_hash).toBe(hashAccessToken(p1RawToken));

    // Retry failed email after provider recovers
    failEmail2 = false;
    const retryRes = await agent
      .post(`/api/admin/email-campaigns/${campaignId}/retry-failed`)
      .set('X-CSRF-Token', csrfToken);
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.data.resetCount).toBe(1);

    await processCampaignBatchOnce(campaignId);
    const afterRetryLogs = await agent.get(`/api/admin/email-campaigns/${campaignId}/logs`);
    const allSent = (afterRetryLogs.body.data.items as Array<{ status: string }>).every(
      (l) => l.status === 'sent'
    );
    expect(allSent).toBe(true);

    // Complete Q1 for p1 via participant consent + webhook and check dashboard/reporting counts
    await agent.get('/api/admin/dashboard'); // verify works
    const p1Consent = await (await import('supertest')).default(app)
      .post(`/api/participant/${p1RawToken}/consent`)
      .send({ decision: 'consented' });
    expect(p1Consent.status).toBe(200);

    const q1Payload = {
      questionnaireNumber: 1,
      participantCode: p1Code,
      googleResponseId: 'rep-test-q1',
      submittedAt: new Date().toISOString()
    };
    const sig = buildSignedWebhookRequest(q1Payload);
    await (await import('supertest')).default(app)
      .post('/api/integrations/google-forms/submission')
      .set('X-Webhook-Timestamp', sig.timestamp)
      .set('X-Webhook-Signature', sig.signature)
      .set('Content-Type', 'application/json')
      .send(sig.rawBody);

    const dashRes = await agent.get('/api/admin/dashboard');
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.summary.totalSampled).toBe(2);
    expect(dashRes.body.data.summary.invitationsSent).toBe(2);
    expect(dashRes.body.data.summary.participantsStarted).toBe(1);
    expect(dashRes.body.data.summary.questionnaireCompletions[0].completedCount).toBe(1);

    // Export Tracking CSV & XLSX
    const csvExport = await agent.get('/api/admin/reports/export?reportType=tracking&format=csv');
    expect(csvExport.status).toBe(200);
    expect(csvExport.text).toContain(p1Code);
    expect(csvExport.text).not.toContain('email1@example.com'); // Tracking export omits PII!

    const xlsxExport = await agent.get('/api/admin/reports/export?reportType=contacts&format=xlsx');
    expect(xlsxExport.status).toBe(200);
    expect(xlsxExport.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    void p2Res;
  });
});

import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closePool, query } from '../db/pool.js';
import { generateAccessToken, hashAccessToken } from '../utils/crypto.js';
import { buildSignedWebhookRequest, loginTestAdmin, resetTestDatabase } from './helpers.js';

const app = createApp();

async function createParticipantWithKnownToken(): Promise<{
  participantId: string;
  participantCode: string;
  rawToken: string;
}> {
  const { agent, csrfToken } = await loginTestAdmin(app);
  const res = await agent
    .post('/api/admin/participants')
    .set('X-CSRF-Token', csrfToken)
    .send({
      studentNumber: 'SYN-FLOW-01',
      fullName: 'Flow Synthetic Student',
      email: 'flow01@example.com',
      school: 'School of Computing',
      programme: 'BSc Computer Science',
      yearOfStudy: '2'
    });
  const participantId = res.body.data.id as string;
  const participantCode = res.body.data.participantCode as string;

  const rawToken = generateAccessToken();
  const tokenHash = hashAccessToken(rawToken);
  await query('UPDATE participants SET access_token_hash = $1 WHERE id = $2', [
    tokenHash,
    participantId
  ]);

  return { participantId, participantCode, rawToken };
}

describe('Participant Portal & Google Forms Webhook Sequential Progression', () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await closePool();
  });

  it('rejects invalid participant tokens and unauthenticated/badly-signed webhooks', async () => {
    const badTokenRes = await request(app).get('/api/participant/invalid-token-value-1234567890');
    expect(badTokenRes.status).toBe(404);

    const noAuthWebhook = await request(app)
      .post('/api/integrations/google-forms/submission')
      .send({
        questionnaireNumber: 1,
        participantCode: 'MOST-ABC123',
        googleResponseId: 'resp-1',
        submittedAt: new Date().toISOString()
      });
    expect(noAuthWebhook.status).toBe(401);

    const badSigWebhook = await request(app)
      .post('/api/integrations/google-forms/submission')
      .set('X-Webhook-Timestamp', String(Date.now()))
      .set('X-Webhook-Signature', 'sha256=0000000000000000000000000000000000000000000000000000000000000000')
      .send({
        questionnaireNumber: 1,
        participantCode: 'MOST-ABC123',
        googleResponseId: 'resp-1',
        submittedAt: new Date().toISOString()
      });
    expect(badSigWebhook.status).toBe(401);
  });

  it('enforces consent, strict sequential progression 1->2->3->4, idempotency, and resume', async () => {
    const { participantCode, rawToken } = await createParticipantWithKnownToken();

    // Configure dummy valid https form URLs on the 4 questionnaires via admin
    const { agent, csrfToken } = await loginTestAdmin(app);
    const qListRes = await agent.get('/api/admin/questionnaires');
    const questionnaires = qListRes.body.data.items as Array<{ id: string; sequence_number: number }>;
    for (const q of questionnaires) {
      await agent
        .patch(`/api/admin/questionnaires/${q.id}`)
        .set('X-CSRF-Token', csrfToken)
        .send({
          googleFormId: `form-${q.sequence_number}`,
          googleFormUrl: `https://docs.google.com/forms/d/e/synthetic-form-${q.sequence_number}/viewform`,
          participantCodeEntryId: 'entry.111222333'
        });
    }

    // 1. Participant opens link: all questionnaires locked before consent
    const overviewRes = await request(app).get(`/api/participant/${rawToken}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.participant.participantCode).toBe(participantCode);
    expect(overviewRes.body.data.progress.percentage).toBe(0);
    expect(
      overviewRes.body.data.progress.questionnaires.every(
        (q: { status: string }) => q.status === 'locked'
      )
    ).toBe(true);

    // 2. Webhook before consent is rejected
    const preConsentPayload = {
      questionnaireNumber: 1,
      participantCode,
      googleResponseId: 'resp-pre-consent',
      submittedAt: new Date().toISOString()
    };
    const preSig = buildSignedWebhookRequest(preConsentPayload);
    const preWebhookRes = await request(app)
      .post('/api/integrations/google-forms/submission')
      .set('X-Webhook-Timestamp', preSig.timestamp)
      .set('X-Webhook-Signature', preSig.signature)
      .set('Content-Type', 'application/json')
      .send(preSig.rawBody);
    expect(preWebhookRes.status).toBe(409);
    expect(preWebhookRes.body.error.code).toBe('CONSENT_REQUIRED');

    // 3. Record participant consent -> Q1 unlocks, Q2-4 remain locked
    const consentRes = await request(app)
      .post(`/api/participant/${rawToken}/consent`)
      .send({ decision: 'consented' });
    expect(consentRes.status).toBe(200);
    expect(consentRes.body.data.progress.questionnaires[0].status).toBe('current');
    expect(consentRes.body.data.progress.questionnaires[0].formLinks.directUrl).toContain(
      `entry.111222333=${participantCode}`
    );
    expect(consentRes.body.data.progress.questionnaires[1].status).toBe('locked');
    expect(consentRes.body.data.progress.questionnaires[1].formLinks).toBeNull();

    // 4. Attempting to skip directly to Questionnaire 2 via webhook is rejected
    const skipPayload = {
      questionnaireNumber: 2,
      participantCode,
      googleResponseId: 'resp-skip-2',
      submittedAt: new Date().toISOString()
    };
    const skipSig = buildSignedWebhookRequest(skipPayload);
    const skipRes = await request(app)
      .post('/api/integrations/google-forms/submission')
      .set('X-Webhook-Timestamp', skipSig.timestamp)
      .set('X-Webhook-Signature', skipSig.signature)
      .set('Content-Type', 'application/json')
      .send(skipSig.rawBody);
    expect(skipRes.status).toBe(409);
    expect(skipRes.body.error.code).toBe('SEQUENCE_VIOLATION');

    // 5. Invalid participant code rejected
    const badCodePayload = {
      questionnaireNumber: 1,
      participantCode: 'MOST-NOPE99',
      googleResponseId: 'resp-bad-code',
      submittedAt: new Date().toISOString()
    };
    const badCodeSig = buildSignedWebhookRequest(badCodePayload);
    const badCodeRes = await request(app)
      .post('/api/integrations/google-forms/submission')
      .set('X-Webhook-Timestamp', badCodeSig.timestamp)
      .set('X-Webhook-Signature', badCodeSig.signature)
      .set('Content-Type', 'application/json')
      .send(badCodeSig.rawBody);
    expect(badCodeRes.status).toBe(404);

    // 6. Manual check-submission before Q1 submitted reports verification pending
    const checkPendingRes = await request(app)
      .post(`/api/participant/${rawToken}/check-submission`)
      .send({ questionnaireNumber: 1 });
    expect(checkPendingRes.status).toBe(200);
    expect(checkPendingRes.body.data.verified).toBe(false);

    // 7. Submit Q1 -> 25%, Q2 unlocked
    const q1Payload = {
      questionnaireNumber: 1,
      participantCode,
      googleResponseId: 'google-resp-q1',
      submittedAt: new Date().toISOString()
    };
    const q1Sig = buildSignedWebhookRequest(q1Payload);
    const q1Webhook = await request(app)
      .post('/api/integrations/google-forms/submission')
      .set('X-Webhook-Timestamp', q1Sig.timestamp)
      .set('X-Webhook-Signature', q1Sig.signature)
      .set('Content-Type', 'application/json')
      .send(q1Sig.rawBody);
    expect(q1Webhook.status).toBe(201);

    // 8. Duplicate Q1 webhook replay is idempotent (no double-count)
    const q1ReplaySig = buildSignedWebhookRequest(q1Payload);
    const q1Replay = await request(app)
      .post('/api/integrations/google-forms/submission')
      .set('X-Webhook-Timestamp', q1ReplaySig.timestamp)
      .set('X-Webhook-Signature', q1ReplaySig.signature)
      .set('Content-Type', 'application/json')
      .send(q1ReplaySig.rawBody);
    expect(q1Replay.status).toBe(200);
    expect(q1Replay.body.data.status).toBe('already_recorded');

    // Resume / check progress shows Q1 completed (25%) and Q2 current
    const afterQ1 = await request(app).get(`/api/participant/${rawToken}/progress`);
    expect(afterQ1.status).toBe(200);
    expect(afterQ1.body.data.progress.completedCount).toBe(1);
    expect(afterQ1.body.data.progress.percentage).toBe(25);
    expect(afterQ1.body.data.progress.questionnaires[0].status).toBe('completed');
    expect(afterQ1.body.data.progress.questionnaires[1].status).toBe('current');
    expect(afterQ1.body.data.progress.questionnaires[2].status).toBe('locked');

    // 9. Submit Q2, Q3, Q4 sequentially -> 100% completed
    for (const seq of [2, 3, 4]) {
      const payload = {
        questionnaireNumber: seq,
        participantCode,
        googleResponseId: `google-resp-q${seq}`,
        submittedAt: new Date().toISOString()
      };
      const sig = buildSignedWebhookRequest(payload);
      const res = await request(app)
        .post('/api/integrations/google-forms/submission')
        .set('X-Webhook-Timestamp', sig.timestamp)
        .set('X-Webhook-Signature', sig.signature)
        .set('Content-Type', 'application/json')
        .send(sig.rawBody);
      expect(res.status).toBe(201);
      expect(res.body.data.allCompleted).toBe(seq === 4);
    }

    const finalProgress = await request(app).get(`/api/participant/${rawToken}/progress`);
    expect(finalProgress.status).toBe(200);
    expect(finalProgress.body.data.progress.percentage).toBe(100);
    expect(finalProgress.body.data.progress.isAllCompleted).toBe(true);
    expect(finalProgress.body.data.participant.completedAt).not.toBeNull();
  });

  it('allows participant access by registered email and rejects unknown emails', async () => {
    const { participantCode } = await createParticipantWithKnownToken();

    const unknownRes = await request(app)
      .post('/api/participant/access-by-email')
      .send({ email: 'not-in-study@example.com' });
    expect(unknownRes.status).toBe(404);
    expect(unknownRes.body.error.code).toBe('EMAIL_NOT_FOUND');

    const okRes = await request(app)
      .post('/api/participant/access-by-email')
      .send({ email: 'FLOW01@example.com' });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.participantCode).toBe(participantCode);
    expect(typeof okRes.body.data.token).toBe('string');

    const overviewRes = await request(app).get(`/api/participant/${okRes.body.data.token}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.participant.participantCode).toBe(participantCode);
  });
});

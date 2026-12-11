import request from 'supertest';
import type { Express } from 'express';
import { getEnv } from '../config/env.js';
import { runMigrations } from '../db/migrate.js';
import { query } from '../db/pool.js';
import { seedDatabase } from '../db/seed.js';
import { computeWebhookSignature } from '../utils/crypto.js';

export async function resetTestDatabase(): Promise<void> {
  process.env.NODE_ENV = 'test';
  const dbUrl = getEnv().DATABASE_URL;
  if (
    !dbUrl.includes('localhost') &&
    !dbUrl.includes('127.0.0.1') &&
    process.env.ALLOW_REMOTE_TEST_DB !== 'true'
  ) {
    throw new Error('Refusing to run destructive test reset against non-local DATABASE_URL');
  }
  await runMigrations();
  await query(`
    TRUNCATE TABLE
      audit_logs,
      email_logs,
      email_campaigns,
      questionnaire_submissions,
      participant_token_history,
      participant_contacts,
      participants,
      questionnaires,
      portal_settings,
      admins
    RESTART IDENTITY CASCADE
  `);
  await seedDatabase();
}

export async function loginTestAdmin(
  app: Express,
  email = getEnv().SEED_ADMIN_EMAIL,
  password = getEnv().SEED_ADMIN_PASSWORD
): Promise<{ agent: ReturnType<typeof request.agent>; csrfToken: string }> {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email, password });
  if (res.status !== 200) {
    throw new Error(`Test login failed (${res.status}): ${JSON.stringify(res.body)}`);
  }
  const csrfToken = res.body.data.csrfToken as string;
  return { agent, csrfToken };
}

export function buildSignedWebhookRequest(payload: {
  questionnaireNumber: number;
  participantCode: string;
  googleResponseId: string;
  submittedAt: string;
}) {
  const env = getEnv();
  const rawBody = JSON.stringify(payload);
  const timestamp = String(Date.now());
  const signature = computeWebhookSignature(env.GOOGLE_WEBHOOK_SECRET, timestamp, rawBody);
  return { rawBody, timestamp, signature };
}

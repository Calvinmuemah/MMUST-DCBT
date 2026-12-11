import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { getEnv } from '../config/env.js';
import { closePool } from '../db/pool.js';
import { loginTestAdmin, resetTestDatabase } from './helpers.js';

const app = createApp();

describe('Admin Authentication, CSRF, and RBAC', () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await closePool();
  });

  it('logs in super_admin via HTTP-only cookie and fetches /api/auth/me', async () => {
    const env = getEnv();
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: env.SEED_ADMIN_EMAIL, password: env.SEED_ADMIN_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.admin.role).toBe('super_admin');
    expect(res.headers['set-cookie']).toBeDefined();
    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.includes('most_dcbt_session') && c.includes('HttpOnly'))).toBe(true);

    const { agent } = await loginTestAdmin(app);
    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.admin.email).toBe(env.SEED_ADMIN_EMAIL);
  });

  it('rejects invalid admin credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: getEnv().SEED_ADMIN_EMAIL, password: 'WrongPassword123!' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('enforces CSRF protection on state-changing admin requests', async () => {
    const { agent } = await loginTestAdmin(app);
    // Missing X-CSRF-Token header
    const res = await agent.post('/api/admin/participants').send({
      studentNumber: 'MMUST/001/2025',
      fullName: 'Synthetic Student',
      email: 'synthetic1@example.com',
      school: 'SCI',
      programme: 'BSc Computer Science',
      yearOfStudy: '2'
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_TOKEN_INVALID');
  });

  it('enforces role-based access control for analyst vs super_admin', async () => {
    const { agent: superAgent, csrfToken: superCsrf } = await loginTestAdmin(app);

    const createAnalystRes = await superAgent
      .post('/api/admin/users')
      .set('X-CSRF-Token', superCsrf)
      .send({
        fullName: 'Study Analyst',
        email: 'analyst@example.com',
        password: 'AnalystStrongPassword123!',
        role: 'analyst'
      });
    expect(createAnalystRes.status).toBe(201);

    // Create a synthetic participant as super_admin
    const createPartRes = await superAgent
      .post('/api/admin/participants')
      .set('X-CSRF-Token', superCsrf)
      .send({
        studentNumber: 'SYN-1001',
        fullName: 'Synthetic Person',
        email: 'syn1001@example.com',
        school: 'School of Education',
        programme: 'BEd Science',
        yearOfStudy: '3'
      });
    expect(createPartRes.status).toBe(201);

    // Log in as analyst
    const { agent: analystAgent, csrfToken: analystCsrf } = await loginTestAdmin(
      app,
      'analyst@example.com',
      'AnalystStrongPassword123!'
    );

    // Analyst can view de-identified participant list, with contacts hidden
    const listRes = await analystAgent.get('/api/admin/participants');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.contactsVisible).toBe(false);
    expect(listRes.body.data.items[0].email).toBeNull();
    expect(listRes.body.data.items[0].student_number).toBeNull();

    // Analyst cannot create participants or export contact report
    const forbiddenCreate = await analystAgent
      .post('/api/admin/participants')
      .set('X-CSRF-Token', analystCsrf)
      .send({
        studentNumber: 'SYN-1002',
        fullName: 'Blocked Person',
        email: 'syn1002@example.com',
        school: 'SCI',
        programme: 'CS',
        yearOfStudy: '1'
      });
    expect(forbiddenCreate.status).toBe(403);

    const forbiddenExport = await analystAgent.get(
      '/api/admin/reports/export?reportType=contacts&format=csv'
    );
    expect(forbiddenExport.status).toBe(403);
  });

  it('allows localhost dev origins on alternate ports and blocks untrusted origins', async () => {
    const allowedRes = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5174');
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.headers['access-control-allow-origin']).toBe('http://localhost:5174');

    const blockedRes = await request(app)
      .get('/api/health')
      .set('Origin', 'https://untrusted-origin.example.net');
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.error.code).toBe('CORS_ORIGIN_NOT_ALLOWED');
  });
});

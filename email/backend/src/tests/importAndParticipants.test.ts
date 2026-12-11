import ExcelJS from 'exceljs';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closePool, query } from '../db/pool.js';
import { loginTestAdmin, resetTestDatabase } from './helpers.js';

const app = createApp();

describe('Participant CSV/Excel Import and Management', () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await closePool();
  });

  it('validates CSV preview, separates invalid and duplicate rows, and commits valid rows with hashed tokens', async () => {
    const { agent, csrfToken } = await loginTestAdmin(app);

    const csvContent = [
      'student_number,full_name,email,phone_number,school,programme,year_of_study,gender',
      'SYN-001,Alice Test,alice.test@example.com,+254700000001,SCI,BSc IT,2,Female',
      'SYN-002,Bob Test,bob.test@example.com,,SASS,BA Sociology,3,Male',
      'SYN-002,Bob Duplicate,bob.dup@example.com,,SASS,BA Sociology,3,Male',
      'SYN-003,Bad Email,not-an-email,,SCI,BSc IT,1,',
      'SYN-004,Alice Dup Email,alice.test@example.com,,SCI,BSc IT,2,Female'
    ].join('\n');

    const previewRes = await agent
      .post('/api/admin/participants/import/preview')
      .set('X-CSRF-Token', csrfToken)
      .attach('file', Buffer.from(csvContent, 'utf8'), 'students.csv');

    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.summary).toEqual({
      recordsFound: 5,
      validRecords: 2,
      invalidRecords: 1,
      duplicateRecords: 2,
      readyForImport: 2
    });
    expect(previewRes.body.data.invalidRows).toHaveLength(1);
    expect(previewRes.body.data.duplicateRows).toHaveLength(2);

    const commitRes = await agent
      .post('/api/admin/participants/import')
      .set('X-CSRF-Token', csrfToken)
      .send({ rows: previewRes.body.data.validRows });

    expect(commitRes.status).toBe(201);
    expect(commitRes.body.data.importedCount).toBe(2);

    // Verify participant codes generated & only SHA-256 token hashes stored
    const dbRes = await query<{ participant_code: string; access_token_hash: string }>(
      'SELECT participant_code, access_token_hash FROM participants ORDER BY created_at ASC'
    );
    expect(dbRes.rows).toHaveLength(2);
    expect(dbRes.rows[0]!.participant_code).toMatch(/^MMUST-[A-Z0-9]{6}$/);
    expect(dbRes.rows[0]!.access_token_hash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('supports Excel (.xlsx) import and detects duplicates against existing DB records', async () => {
    const { agent, csrfToken } = await loginTestAdmin(app);

    await agent
      .post('/api/admin/participants')
      .set('X-CSRF-Token', csrfToken)
      .send({
        studentNumber: 'SYN-EXISTING',
        fullName: 'Existing Synthetic',
        email: 'existing@example.com',
        school: 'SEDU',
        programme: 'BEd Arts',
        yearOfStudy: '4'
      });

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Sample');
    ws.addRow(['Student Number', 'Name', 'Email', 'School', 'Programme', 'Year']);
    ws.addRow(['SYN-EXISTING', 'Existing Synthetic', 'other@example.com', 'SEDU', 'BEd Arts', '4']);
    ws.addRow(['SYN-NEW-1', 'New Synthetic', 'new.syn1@example.com', 'SON', 'BSc Nursing', '1']);
    const xlsxBuffer = Buffer.from(await wb.xlsx.writeBuffer());

    const previewRes = await agent
      .post('/api/admin/participants/import/preview')
      .set('X-CSRF-Token', csrfToken)
      .attach('file', xlsxBuffer, 'sample.xlsx');

    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.summary.validRecords).toBe(1);
    expect(previewRes.body.data.summary.duplicateRecords).toBe(1);
  });

  it('supports withdrawal and super_admin contact redaction', async () => {
    const { agent, csrfToken } = await loginTestAdmin(app);
    const createRes = await agent
      .post('/api/admin/participants')
      .set('X-CSRF-Token', csrfToken)
      .send({
        studentNumber: 'SYN-WD-1',
        fullName: 'Withdraw Test',
        email: 'withdraw@example.com',
        school: 'SPH',
        programme: 'BSc Public Health',
        yearOfStudy: '2'
      });
    const participantId = createRes.body.data.id as string;

    const wdRes = await agent
      .post(`/api/admin/participants/${participantId}/withdraw`)
      .set('X-CSRF-Token', csrfToken)
      .send({ reason: 'Participant requested withdrawal via email' });
    expect(wdRes.status).toBe(200);

    const redactRes = await agent
      .post(`/api/admin/participants/${participantId}/redact-contacts`)
      .set('X-CSRF-Token', csrfToken);
    expect(redactRes.status).toBe(200);

    const detailRes = await agent.get(`/api/admin/participants/${participantId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.participant.email).toBeNull();
    expect(detailRes.body.data.participant.consent_status).toBe('withdrawn');
  });
});

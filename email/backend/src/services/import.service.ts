import { parse as parseCsv } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import { z } from 'zod';
import { withTransaction } from '../db/pool.js';
import {
  findExistingContactsSet,
  insertParticipantWithContact
} from '../queries/participants.queries.js';
import type { ImportCommitRow } from '../schemas/participant.schema.js';
import {
  generateAccessToken,
  generateParticipantCode,
  hashAccessToken
} from '../utils/crypto.js';
import { BadRequestError } from '../utils/errors.js';
import { recordAudit } from './audit.service.js';

export interface ParsedPreviewInvalidRow {
  rowNumber: number;
  rawData: Record<string, string>;
  errors: string[];
}

export interface ParsedPreviewDuplicateRow {
  rowNumber: number;
  rawData: Record<string, string>;
  reason: string;
}

export interface ImportPreviewResult {
  summary: {
    recordsFound: number;
    validRecords: number;
    invalidRecords: number;
    duplicateRecords: number;
    readyForImport: number;
  };
  validRows: ImportCommitRow[];
  invalidRows: ParsedPreviewInvalidRow[];
  duplicateRows: ParsedPreviewDuplicateRow[];
}

const HEADER_ALIASES: Record<string, keyof ImportCommitRow> = {
  student_number: 'studentNumber',
  studentnumber: 'studentNumber',
  student_no: 'studentNumber',
  reg_no: 'studentNumber',
  registration_number: 'studentNumber',
  reg_number: 'studentNumber',
  full_name: 'fullName',
  fullname: 'fullName',
  name: 'fullName',
  student_name: 'fullName',
  email: 'email',
  email_address: 'email',
  username: 'email',
  phone: 'phoneNumber',
  phone_number: 'phoneNumber',
  phonenumber: 'phoneNumber',
  mobile: 'phoneNumber',
  school: 'school',
  faculty: 'school',
  programme: 'programme',
  program: 'programme',
  course: 'programme',
  year_of_study: 'yearOfStudy',
  current_year_of_study: 'yearOfStudy',
  yearofstudy: 'yearOfStudy',
  year: 'yearOfStudy',
  study_year: 'yearOfStudy',
  gender: 'gender',
  sex: 'gender'
};

const rowValidationSchema = z.object({
  studentNumber: z.string().trim().min(2, 'Student number is required').max(60),
  fullName: z.string().trim().min(2, 'Full name is required').max(160),
  email: z.string().trim().email('Valid email address is required').max(255),
  phoneNumber: z.string().trim().max(40).optional().nullable(),
  school: z.string().trim().min(1, 'School is required').max(160),
  programme: z.string().trim().min(1, 'Programme is required').max(160),
  yearOfStudy: z.string().trim().min(1, 'Year of study is required').max(40),
  gender: z.string().trim().max(40).optional().nullable()
});

function normalizeHeader(rawHeader: string): string {
  return rawHeader.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

function cellValueToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object' && val !== null && 'text' in val) {
    return String((val as { text: unknown }).text ?? '').trim();
  }
  if (typeof val === 'object' && val !== null && 'result' in val) {
    return String((val as { result: unknown }).result ?? '').trim();
  }
  return String(val).trim();
}

async function extractRawRowsFromBuffer(
  buffer: Buffer,
  filename: string
): Promise<Array<{ rowNumber: number; raw: Record<string, string> }>> {
  const lower = filename.toLowerCase();

  if (lower.endsWith('.csv')) {
    const text = buffer.toString('utf8');
    const records = parseCsv(text, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      bom: true
    }) as Array<Record<string, unknown>>;

    return records.map((rec, idx) => {
      const normalized: Record<string, string> = {};
      for (const [k, v] of Object.entries(rec)) {
        normalized[k] = cellValueToString(v);
      }
      return { rowNumber: idx + 2, raw: normalized };
    });
  }

  if (lower.endsWith('.xlsx')) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      throw new BadRequestError('Excel workbook contains no worksheets');
    }

    const headerRow = worksheet.getRow(1);
    const headers: string[] = [];
    headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      headers[colNumber] = cellValueToString(cell.value);
    });

    const rows: Array<{ rowNumber: number; raw: Record<string, string> }> = [];
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return;
      const raw: Record<string, string> = {};
      let hasAnyValue = false;
      for (let col = 1; col < headers.length; col += 1) {
        const headerName = headers[col];
        if (!headerName) continue;
        const valueStr = cellValueToString(row.getCell(col).value);
        if (valueStr !== '') hasAnyValue = true;
        raw[headerName] = valueStr;
      }
      if (hasAnyValue) {
        rows.push({ rowNumber, raw });
      }
    });

    return rows;
  }

  throw new BadRequestError('Unsupported file format. Upload a .csv or .xlsx file.');
}

function mapRawRowToCandidate(raw: Record<string, string>): Record<string, string | null> {
  const mapped: Record<string, string | null> = {
    studentNumber: '',
    fullName: '',
    email: '',
    phoneNumber: null,
    school: '',
    programme: 'Not provided',
    yearOfStudy: '',
    gender: null
  };

  for (const [key, value] of Object.entries(raw)) {
    const alias = HEADER_ALIASES[normalizeHeader(key)];
    if (alias) {
      mapped[alias] = value === '' ? (alias === 'phoneNumber' || alias === 'gender' ? null : '') : value;
    }
  }

  // The sampled batch workbooks do not include programme, and one row may have
  // no year recorded. Keep those records importable while representing the gap
  // explicitly instead of inventing a value.
  if (!mapped.programme?.trim()) mapped.programme = 'Not provided';
  if (!mapped.yearOfStudy?.trim()) mapped.yearOfStudy = 'Not provided';

  return mapped;
}

export async function previewParticipantImport(
  buffer: Buffer,
  filename: string,
  batchNumber?: number
): Promise<ImportPreviewResult> {
  const rawRows = await extractRawRowsFromBuffer(buffer, filename);
  if (rawRows.length === 0) {
    throw new BadRequestError('Uploaded file contains no participant data rows');
  }

  const existing = await findExistingContactsSet();
  const seenStudentNumbers = new Set<string>();
  const seenEmails = new Set<string>();

  const validRows: ImportCommitRow[] = [];
  const invalidRows: ParsedPreviewInvalidRow[] = [];
  const duplicateRows: ParsedPreviewDuplicateRow[] = [];

  for (const item of rawRows) {
    const candidate = mapRawRowToCandidate(item.raw);
    const parsed = rowValidationSchema.safeParse(candidate);

    if (!parsed.success) {
      invalidRows.push({
        rowNumber: item.rowNumber,
        rawData: item.raw,
        errors: parsed.error.issues.map((i) => i.message)
      });
      continue;
    }

    const row = parsed.data;
    const normStudent = row.studentNumber.trim().toUpperCase();
    const normEmail = row.email.trim().toLowerCase();

    if (seenStudentNumbers.has(normStudent)) {
      duplicateRows.push({
        rowNumber: item.rowNumber,
        rawData: item.raw,
        reason: `Duplicate student number ${normStudent} within uploaded file`
      });
      continue;
    }

    if (seenEmails.has(normEmail)) {
      duplicateRows.push({
        rowNumber: item.rowNumber,
        rawData: item.raw,
        reason: `Duplicate email ${normEmail} within uploaded file`
      });
      continue;
    }

    const existingByStudentNumber = existing.contactsByStudentNumber.get(normStudent);
    const existingByEmail = existing.contactsByEmail.get(normEmail);

    if (
      existingByStudentNumber &&
      existingByStudentNumber.email === normEmail &&
      batchNumber !== undefined
    ) {
      seenStudentNumbers.add(normStudent);
      seenEmails.add(normEmail);
      validRows.push({ ...row, studentNumber: normStudent, email: normEmail, batchNumber });
      continue;
    }

    if (existingByStudentNumber || existingByEmail) {
      duplicateRows.push({
        rowNumber: item.rowNumber,
        rawData: item.raw,
        reason: existingByStudentNumber
          ? `Student number ${normStudent} already exists with a different email address`
          : `Email ${normEmail} already belongs to a different participant`
      });
      continue;
    }

    seenStudentNumbers.add(normStudent);
    seenEmails.add(normEmail);

    validRows.push({
      studentNumber: normStudent,
      fullName: row.fullName.trim(),
      email: normEmail,
      phoneNumber: row.phoneNumber?.trim() || null,
      school: row.school.trim(),
      programme: row.programme.trim(),
      batchNumber: batchNumber ?? null,
      yearOfStudy: row.yearOfStudy.trim(),
      gender: row.gender?.trim() || null
    });
  }

  return {
    summary: {
      recordsFound: rawRows.length,
      validRecords: validRows.length,
      invalidRecords: invalidRows.length,
      duplicateRecords: duplicateRows.length,
      readyForImport: validRows.length
    },
    validRows,
    invalidRows,
    duplicateRows
  };
}

export async function commitParticipantImport(
  rows: ImportCommitRow[],
  adminId: string,
  ipAddress?: string
): Promise<{ importedCount: number; skippedDuplicates: number; updatedBatchCount: number }> {
  const existing = await findExistingContactsSet();
  const usedCodes = new Set(existing.participantCodes);

  let importedCount = 0;
  let skippedDuplicates = 0;
  let updatedBatchCount = 0;

  await withTransaction(async (client) => {
    for (const row of rows) {
      const normStudent = row.studentNumber.trim().toUpperCase();
      const normEmail = row.email.trim().toLowerCase();

      const existingByStudentNumber = existing.contactsByStudentNumber.get(normStudent);
      if (
        existingByStudentNumber &&
        existingByStudentNumber.email === normEmail &&
        row.batchNumber !== undefined &&
        row.batchNumber !== null
      ) {
        await client.query(
          'UPDATE participants SET batch_number = $2, updated_at = NOW() WHERE id = $1',
          [existingByStudentNumber.participantId, row.batchNumber]
        );
        updatedBatchCount += 1;
        continue;
      }

      if (existing.studentNumbers.has(normStudent) || existing.emails.has(normEmail)) {
        skippedDuplicates += 1;
        continue;
      }

      let code = generateParticipantCode('MMUST', 6);
      while (usedCodes.has(code)) {
        code = generateParticipantCode('MMUST', 6);
      }
      usedCodes.add(code);

      const initialRawToken = generateAccessToken();
      const tokenHash = hashAccessToken(initialRawToken);

      await insertParticipantWithContact(client, {
        participantCode: code,
        accessTokenHash: tokenHash,
        studentNumber: normStudent,
        fullName: row.fullName,
        email: normEmail,
        phoneNumber: row.phoneNumber ?? null,
        school: row.school,
        programme: row.programme,
        batchNumber: row.batchNumber ?? null,
        yearOfStudy: row.yearOfStudy,
        gender: row.gender ?? null
      });

      existing.studentNumbers.add(normStudent);
      existing.emails.add(normEmail);
      importedCount += 1;
    }

    await recordAudit(
      {
        adminId,
        action: 'PARTICIPANTS_IMPORTED',
        entityType: 'participant',
        metadata: {
          requestedCount: rows.length,
          importedCount,
          skippedDuplicates,
          updatedBatchCount
        },
        ipAddress: ipAddress ?? null
      },
      client
    );
  });

  return { importedCount, skippedDuplicates, updatedBatchCount };
}

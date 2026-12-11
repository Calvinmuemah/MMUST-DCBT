import ExcelJS from 'exceljs';
import type { AdminRole } from '../middleware/auth.js';
import {
  queryContactReportRows,
  queryDashboardAndReportSummary,
  queryTrackingReportRows
} from '../queries/reports.queries.js';
import type { ReportExportQuery, ReportsFilterQuery } from '../schemas/reports.schema.js';
import { ForbiddenError } from '../utils/errors.js';
import { recordAudit } from './audit.service.js';

function escapeCsvField(val: unknown): string {
  if (val === null || val === undefined) return '';
  const str = val instanceof Date ? val.toISOString() : String(val);
  // Neutralize CSV formula injection (=, +, -, @, \t, \r)
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function buildCsv(headers: string[], rows: Array<Array<unknown>>): Buffer {
  const lines = [
    headers.map(escapeCsvField).join(','),
    ...rows.map((r) => r.map(escapeCsvField).join(','))
  ];
  return Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf8');
}

async function buildXlsx(
  sheetName: string,
  headers: string[],
  rows: Array<Array<unknown>>
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  sheet.addRow(headers);
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };
  for (const r of rows) {
    sheet.addRow(r.map((cell) => (cell instanceof Date ? cell.toISOString() : cell ?? '')));
  }
  sheet.columns.forEach((col) => {
    col.width = 22;
  });
  const arrayBuf = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuf);
}

export async function getDashboardOverview() {
  const emptyFilter: ReportsFilterQuery = {
    school: '',
    programme: '',
    yearOfStudy: '',
    gender: '',
    invitationStatus: '',
    completionStatus: '',
    dateFrom: '',
    dateTo: '',
    page: 1,
    pageSize: 50
  };
  return queryDashboardAndReportSummary(emptyFilter);
}

export async function getReportsSummary(filters: ReportsFilterQuery) {
  return queryDashboardAndReportSummary(filters);
}

export async function getReportsParticipants(filters: ReportsFilterQuery) {
  const offset = (filters.page - 1) * filters.pageSize;
  const { items, total } = await queryTrackingReportRows(filters, filters.pageSize, offset);
  return {
    items,
    pagination: {
      page: filters.page,
      pageSize: filters.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / filters.pageSize))
    }
  };
}

export async function exportReportFile(
  q: ReportExportQuery,
  adminId: string,
  role: AdminRole,
  ipAddress?: string
): Promise<{ buffer: Buffer; filename: string; contentType: string }> {
  if (q.reportType === 'contacts' && role !== 'super_admin' && role !== 'research_admin') {
    throw new ForbiddenError('Contact management exports require Research Admin or Super Admin role');
  }

  let headers: string[];
  let rows: Array<Array<unknown>>;
  let sheetName: string;
  const dateStamp = new Date().toISOString().slice(0, 10);

  if (q.reportType === 'contacts') {
    const items = await queryContactReportRows(q);
    sheetName = 'Contact Management Report';
    headers = [
      'Participant Code',
      'Student Number',
      'Full Name',
      'Email',
      'Phone Number',
      'School',
      'Programme',
      'Year of Study',
      'Invitation Status',
      'Last Sent At',
      'Last Error'
    ];
    rows = items.map((r) => [
      r.participant_code,
      r.student_number,
      r.full_name,
      r.email,
      r.phone_number ?? '',
      r.school,
      r.programme,
      r.year_of_study,
      r.invitation_status,
      r.last_sent_at ?? '',
      r.last_error ?? ''
    ]);
  } else {
    const { items } = await queryTrackingReportRows(q);
    sheetName = 'Participant Tracking Report';
    headers = [
      'Participant Code',
      'School',
      'Programme',
      'Year of Study',
      'Gender',
      'Consent Status',
      'Invitation Status',
      'Link Opened At',
      'Started At',
      'Completed Count',
      'Q1 Verified At',
      'Q2 Verified At',
      'Q3 Verified At',
      'Q4 Verified At',
      'All Completed At',
      'Last Activity At'
    ];
    rows = items.map((r) => [
      r.participant_code,
      r.school,
      r.programme,
      r.year_of_study,
      r.gender ?? '',
      r.consent_status,
      r.invitation_status,
      r.opened_at ?? '',
      r.started_at ?? '',
      r.completed_count,
      r.q1_completed_at ?? '',
      r.q2_completed_at ?? '',
      r.q3_completed_at ?? '',
      r.q4_completed_at ?? '',
      r.completed_at ?? '',
      r.last_activity_at ?? ''
    ]);
  }

  await recordAudit({
    adminId,
    action: 'REPORT_EXPORTED',
    entityType: 'report',
    metadata: {
      reportType: q.reportType,
      format: q.format,
      rowCount: rows.length
    },
    ipAddress: ipAddress ?? null
  });

  if (q.format === 'xlsx') {
    const buffer = await buildXlsx(sheetName, headers, rows);
    return {
      buffer,
      filename: `most-dcbt-${q.reportType}-${dateStamp}.xlsx`,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    };
  }

  const buffer = buildCsv(headers, rows);
  return {
    buffer,
    filename: `most-dcbt-${q.reportType}-${dateStamp}.csv`,
    contentType: 'text/csv; charset=utf-8'
  };
}

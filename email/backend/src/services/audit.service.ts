import { PoolClient } from 'pg';
import { insertAuditLog, AuditLogInput, listAuditLogs, AuditLogRow } from '../queries/audit.queries.js';

export async function recordAudit(input: AuditLogInput, client?: PoolClient): Promise<void> {
  await insertAuditLog(input, client);
}

export async function getRecentAuditLogs(limit = 50, offset = 0): Promise<AuditLogRow[]> {
  return listAuditLogs(limit, offset);
}

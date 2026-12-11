import { PoolClient } from 'pg';
import { query } from '../db/pool.js';

export interface AuditLogInput {
  adminId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export interface AuditLogRow {
  id: string;
  admin_id: string | null;
  admin_email: string | null;
  admin_name: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  created_at: Date;
}

export async function insertAuditLog(
  input: AuditLogInput,
  client?: PoolClient
): Promise<void> {
  const sql = `
    INSERT INTO audit_logs (admin_id, action, entity_type, entity_id, metadata, ip_address)
    VALUES ($1, $2, $3, $4, $5::jsonb, $6)
  `;
  const params = [
    input.adminId ?? null,
    input.action,
    input.entityType,
    input.entityId ?? null,
    JSON.stringify(input.metadata ?? {}),
    input.ipAddress ?? null
  ];
  if (client) {
    await client.query(sql, params);
  } else {
    await query(sql, params);
  }
}

export async function listAuditLogs(limit = 50, offset = 0): Promise<AuditLogRow[]> {
  const result = await query<AuditLogRow>(
    `SELECT a.id, a.admin_id, ad.email AS admin_email, ad.full_name AS admin_name,
            a.action, a.entity_type, a.entity_id, a.metadata, a.ip_address, a.created_at
     FROM audit_logs a
     LEFT JOIN admins ad ON ad.id = a.admin_id
     ORDER BY a.created_at DESC
     LIMIT $1 OFFSET $2`,
    [limit, offset]
  );
  return result.rows;
}

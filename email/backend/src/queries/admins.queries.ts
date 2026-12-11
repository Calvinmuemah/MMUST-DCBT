import { query } from '../db/pool.js';
import type { AdminRole } from '../middleware/auth.js';

export interface AdminRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  role: AdminRole;
  is_active: boolean;
  last_login_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export type PublicAdminRow = Omit<AdminRow, 'password_hash'>;

export async function findAdminByEmail(email: string): Promise<AdminRow | null> {
  const result = await query<AdminRow>(
    `SELECT id, email, password_hash, full_name, role, is_active, last_login_at, created_at, updated_at
     FROM admins
     WHERE email = $1`,
    [email.toLowerCase().trim()]
  );
  return result.rows[0] ?? null;
}

export async function findAdminById(id: string): Promise<PublicAdminRow | null> {
  const result = await query<PublicAdminRow>(
    `SELECT id, email, full_name, role, is_active, last_login_at, created_at, updated_at
     FROM admins
     WHERE id = $1`,
    [id]
  );
  return result.rows[0] ?? null;
}

export async function listAdmins(): Promise<PublicAdminRow[]> {
  const result = await query<PublicAdminRow>(
    `SELECT id, email, full_name, role, is_active, last_login_at, created_at, updated_at
     FROM admins
     ORDER BY created_at ASC`
  );
  return result.rows;
}

export async function createAdmin(input: {
  email: string;
  passwordHash: string;
  fullName: string;
  role: AdminRole;
}): Promise<PublicAdminRow> {
  const result = await query<PublicAdminRow>(
    `INSERT INTO admins (email, password_hash, full_name, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, email, full_name, role, is_active, last_login_at, created_at, updated_at`,
    [input.email.toLowerCase().trim(), input.passwordHash, input.fullName.trim(), input.role]
  );
  return result.rows[0]!;
}

export async function updateAdminStatusOrRole(
  id: string,
  updates: { role?: AdminRole; isActive?: boolean }
): Promise<PublicAdminRow | null> {
  const result = await query<PublicAdminRow>(
    `UPDATE admins
     SET role = COALESCE($2, role),
         is_active = COALESCE($3, is_active),
         updated_at = NOW()
     WHERE id = $1
     RETURNING id, email, full_name, role, is_active, last_login_at, created_at, updated_at`,
    [id, updates.role ?? null, updates.isActive ?? null]
  );
  return result.rows[0] ?? null;
}

export async function updateAdminLastLogin(id: string): Promise<void> {
  await query('UPDATE admins SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1', [id]);
}

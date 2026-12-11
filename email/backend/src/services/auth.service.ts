import argon2 from 'argon2';
import jwt, { SignOptions } from 'jsonwebtoken';
import { getEnv } from '../config/env.js';
import {
  createAdmin,
  findAdminByEmail,
  listAdmins,
  PublicAdminRow,
  updateAdminLastLogin,
  updateAdminStatusOrRole
} from '../queries/admins.queries.js';
import { recordAudit } from './audit.service.js';
import { ConflictError, NotFoundError, UnauthorizedError } from '../utils/errors.js';
import type { AdminRole } from '../middleware/auth.js';

export interface LoginResult {
  token: string;
  admin: {
    id: string;
    email: string;
    fullName: string;
    role: AdminRole;
  };
}

export async function authenticateAdmin(
  email: string,
  password: string,
  ipAddress?: string
): Promise<LoginResult> {
  const admin = await findAdminByEmail(email);
  if (!admin || !admin.is_active) {
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const valid = await argon2.verify(admin.password_hash, password);
  if (!valid) {
    await recordAudit({
      adminId: admin.id,
      action: 'ADMIN_LOGIN_FAILED',
      entityType: 'admin',
      entityId: admin.id,
      ipAddress: ipAddress ?? null
    });
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const env = getEnv();
  const signOptions: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn']
  };
  const token = jwt.sign(
    { sub: admin.id, role: admin.role },
    env.JWT_ACCESS_SECRET,
    signOptions
  );

  await updateAdminLastLogin(admin.id);
  await recordAudit({
    adminId: admin.id,
    action: 'ADMIN_LOGIN_SUCCESS',
    entityType: 'admin',
    entityId: admin.id,
    ipAddress: ipAddress ?? null
  });

  return {
    token,
    admin: {
      id: admin.id,
      email: admin.email,
      fullName: admin.full_name,
      role: admin.role
    }
  };
}

export async function createNewAdmin(
  actorId: string,
  input: { email: string; password: string; fullName: string; role: AdminRole },
  ipAddress?: string
): Promise<PublicAdminRow> {
  const existing = await findAdminByEmail(input.email);
  if (existing) {
    throw new ConflictError('An admin account with this email already exists');
  }

  const passwordHash = await argon2.hash(input.password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1
  });

  const created = await createAdmin({
    email: input.email,
    passwordHash,
    fullName: input.fullName,
    role: input.role
  });

  await recordAudit({
    adminId: actorId,
    action: 'ADMIN_CREATED',
    entityType: 'admin',
    entityId: created.id,
    metadata: { email: created.email, role: created.role },
    ipAddress: ipAddress ?? null
  });

  return created;
}

export async function getAllAdmins(): Promise<PublicAdminRow[]> {
  return listAdmins();
}

export async function modifyAdmin(
  actorId: string,
  targetId: string,
  updates: { role?: AdminRole; isActive?: boolean },
  ipAddress?: string
): Promise<PublicAdminRow> {
  const updated = await updateAdminStatusOrRole(targetId, updates);
  if (!updated) {
    throw new NotFoundError('Admin account not found');
  }

  await recordAudit({
    adminId: actorId,
    action: 'ADMIN_UPDATED',
    entityType: 'admin',
    entityId: targetId,
    metadata: updates,
    ipAddress: ipAddress ?? null
  });

  return updated;
}

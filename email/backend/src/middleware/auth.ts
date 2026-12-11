import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env.js';
import { findAdminById } from '../queries/admins.queries.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export type AdminRole = 'super_admin' | 'research_admin' | 'analyst';

export interface AuthenticatedAdmin {
  id: string;
  email: string;
  fullName: string;
  role: AdminRole;
}

export interface JwtAdminPayload {
  sub: string;
  role: AdminRole;
  iat?: number;
  exp?: number;
}

export const SESSION_COOKIE_NAME = 'most_dcbt_session';

declare global {
  namespace Express {
    interface Request {
      admin?: AuthenticatedAdmin;
    }
  }
}

export async function requireAdminAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    if (!token) {
      throw new UnauthorizedError('Admin authentication required');
    }

    const env = getEnv();
    let payload: JwtAdminPayload;
    try {
      payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtAdminPayload;
    } catch {
      throw new UnauthorizedError('Session expired or invalid');
    }

    const admin = await findAdminById(payload.sub);
    if (!admin || !admin.is_active) {
      throw new UnauthorizedError('Admin account is inactive or no longer exists');
    }

    req.admin = {
      id: admin.id,
      email: admin.email,
      fullName: admin.full_name,
      role: admin.role
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowedRoles: AdminRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.admin) {
      next(new UnauthorizedError('Admin authentication required'));
      return;
    }
    if (!allowedRoles.includes(req.admin.role)) {
      next(new ForbiddenError('Insufficient role permissions for this operation'));
      return;
    }
    next();
  };
}

import { NextFunction, Request, Response } from 'express';
import { getEnv } from '../config/env.js';
import { SESSION_COOKIE_NAME } from '../middleware/auth.js';
import { clearCsrfCookie, generateCsrfToken, setCsrfCookie } from '../middleware/csrf.js';
import { authenticateAdmin } from '../services/auth.service.js';
import { recordAudit } from '../services/audit.service.js';
import type { LoginInput } from '../schemas/auth.schema.js';

export async function loginController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const body = req.body as LoginInput;
    const result = await authenticateAdmin(body.email, body.password, req.ip);
    const env = getEnv();

    res.cookie(SESSION_COOKIE_NAME, result.token, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: 'lax',
      path: '/',
      maxAge: 8 * 60 * 60 * 1000,
      ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {})
    });

    const csrfToken = generateCsrfToken();
    setCsrfCookie(res, csrfToken);

    res.status(200).json({
      success: true,
      data: {
        admin: result.admin,
        csrfToken
      }
    });
  } catch (err) {
    next(err);
  }
}

export async function logoutController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const env = getEnv();
    if (req.admin) {
      await recordAudit({
        adminId: req.admin.id,
        action: 'ADMIN_LOGOUT',
        entityType: 'admin',
        entityId: req.admin.id,
        ipAddress: req.ip ?? null
      });
    }

    res.clearCookie(SESSION_COOKIE_NAME, {
      path: '/',
      ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {})
    });
    clearCsrfCookie(res);

    res.status(200).json({
      success: true,
      data: { message: 'Logged out successfully' }
    });
  } catch (err) {
    next(err);
  }
}

export function meController(req: Request, res: Response): void {
  const csrfToken = generateCsrfToken();
  setCsrfCookie(res, csrfToken);

  res.status(200).json({
    success: true,
    data: {
      admin: req.admin,
      csrfToken
    }
  });
}

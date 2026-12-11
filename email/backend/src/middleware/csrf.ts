import crypto from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import { getEnv } from '../config/env.js';
import { isAllowedOrigin } from '../config/origins.js';
import { ForbiddenError } from '../utils/errors.js';
import { timingSafeEqualString } from '../utils/crypto.js';

export const CSRF_COOKIE_NAME = 'most_dcbt_csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function generateCsrfToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function setCsrfCookie(res: Response, token: string): void {
  const env = getEnv();
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {})
  });
}

export function clearCsrfCookie(res: Response): void {
  const env = getEnv();
  res.clearCookie(CSRF_COOKIE_NAME, {
    path: '/',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {})
  });
}

/**
 * Enforces Origin/Referer check (when present) and double-submit CSRF token validation
 * on state-changing requests authenticated via HTTP-only cookies.
 */
export function requireCsrf(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  const env = getEnv();
  const origin = req.headers.origin;
  if (origin && !isAllowedOrigin(origin, env)) {
    next(new ForbiddenError('Invalid request origin', 'CSRF_ORIGIN_MISMATCH'));
    return;
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
  const headerToken = req.headers[CSRF_HEADER_NAME] as string | undefined;

  if (!cookieToken || !headerToken || !timingSafeEqualString(cookieToken, headerToken)) {
    next(new ForbiddenError('Invalid or missing CSRF token', 'CSRF_TOKEN_INVALID'));
    return;
  }

  next();
}

import { NextFunction, Request, Response } from 'express';
import { getEnv } from '../../config/env.js';
import { computeWebhookSignature, timingSafeEqualString } from '../../utils/crypto.js';
import { UnauthorizedError } from '../../utils/errors.js';

export interface RequestWithRawBody extends Request {
  rawBody?: string;
}

export function verifyGoogleWebhookSignature(
  req: RequestWithRawBody,
  _res: Response,
  next: NextFunction
): void {
  const env = getEnv();
  const signatureHeader = req.headers['x-webhook-signature'];
  const timestampHeader = req.headers['x-webhook-timestamp'];

  if (typeof signatureHeader !== 'string' || typeof timestampHeader !== 'string') {
    next(new UnauthorizedError('Missing webhook authentication headers', 'WEBHOOK_AUTH_MISSING'));
    return;
  }

  const parsedNum = Number(timestampHeader.trim());
  if (!Number.isFinite(parsedNum) || parsedNum <= 0) {
    next(new UnauthorizedError('Invalid webhook timestamp', 'WEBHOOK_INVALID_TIMESTAMP'));
    return;
  }

  const timestampMs = parsedNum < 1e12 ? parsedNum * 1000 : parsedNum;
  const ageSeconds = Math.abs(Date.now() - timestampMs) / 1000;
  if (ageSeconds > env.GOOGLE_WEBHOOK_MAX_AGE_SECONDS) {
    next(new UnauthorizedError('Webhook timestamp expired', 'WEBHOOK_TIMESTAMP_EXPIRED'));
    return;
  }

  const rawBody = req.rawBody ?? JSON.stringify(req.body ?? {});
  const expectedSignature = computeWebhookSignature(
    env.GOOGLE_WEBHOOK_SECRET,
    timestampHeader.trim(),
    rawBody
  );

  if (!timingSafeEqualString(signatureHeader.trim(), expectedSignature)) {
    next(new UnauthorizedError('Invalid webhook signature', 'WEBHOOK_INVALID_SIGNATURE'));
    return;
  }

  next();
}

import crypto from 'node:crypto';

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // Excludes ambiguous 0/O, 1/I

/**
 * Generates a cryptographically secure URL-safe access token (256-bit entropy).
 */
export function generateAccessToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

/**
 * Hashes an access token using SHA-256 so raw tokens are never stored in PostgreSQL.
 */
export function hashAccessToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

/**
 * Generates a pseudonymous participant reference code like MMUST-7KQ9P2.
 */
export function generateParticipantCode(prefix = 'MMUST', length = 6): string {
  const bytes = crypto.randomBytes(length);
  let suffix = '';
  for (let i = 0; i < length; i += 1) {
    const idx = bytes[i]! % CODE_ALPHABET.length;
    suffix += CODE_ALPHABET[idx]!;
  }
  return `${prefix}-${suffix}`;
}

/**
 * Signs a webhook payload using HMAC-SHA256 over `${timestamp}.${rawBody}`.
 */
export function computeWebhookSignature(secret: string, timestamp: string, rawBody: string): string {
  const hmac = crypto.createHmac('sha256', secret);
  hmac.update(`${timestamp}.${rawBody}`, 'utf8');
  return `sha256=${hmac.digest('hex')}`;
}

/**
 * Constant-time string comparison to prevent timing side-channel attacks.
 */
export function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

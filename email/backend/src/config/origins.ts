import type { AppEnv } from './env.js';

function tryNormalizeOrigin(raw: string): string | null {
  try {
    return new URL(raw.trim()).origin;
  } catch {
    return null;
  }
}

export function getAllowedOrigins(env: AppEnv): Set<string> {
  const allowed = new Set<string>();

  for (const entry of env.CORS_ORIGIN.split(',')) {
    const norm = tryNormalizeOrigin(entry);
    if (norm) {
      allowed.add(norm);
    }
  }

  const publicOrigin = tryNormalizeOrigin(env.PUBLIC_PORTAL_URL);
  if (publicOrigin) {
    allowed.add(publicOrigin);
  }

  if (env.APP_DOMAIN) {
    const domain = env.APP_DOMAIN.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (domain) {
      allowed.add(`https://${domain}`);
      allowed.add(`https://www.${domain}`);
      allowed.add(`https://participants.${domain}`);
      allowed.add(`https://research.${domain}`);
    }
  }

  return allowed;
}

export function isAllowedOrigin(origin: string, env: AppEnv): boolean {
  const normalized = tryNormalizeOrigin(origin);
  if (!normalized) {
    return false;
  }

  if (getAllowedOrigins(env).has(normalized)) {
    return true;
  }

  if (env.NODE_ENV !== 'production') {
    const parsed = new URL(normalized);
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
  }

  return false;
}

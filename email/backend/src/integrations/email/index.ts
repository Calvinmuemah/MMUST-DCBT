import { getEnv } from '../../config/env.js';
import type { EmailProvider } from './EmailProvider.js';
import { GmailApiEmailProvider } from './GmailApiProvider.js';
import { SmtpEmailProvider } from './SmtpProvider.js';

let customProviderOverride: EmailProvider | null = null;

export function getEmailProvider(): EmailProvider {
  if (customProviderOverride) {
    return customProviderOverride;
  }
  const env = getEnv();
  if (env.EMAIL_PROVIDER === 'gmail_api') {
    return new GmailApiEmailProvider();
  }
  return new SmtpEmailProvider();
}

export function setEmailProviderForTests(provider: EmailProvider | null): void {
  customProviderOverride = provider;
}

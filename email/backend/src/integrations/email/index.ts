import { getEnv } from '../../config/env.js';
import type { EmailProvider } from './EmailProvider.js';
import { GmailApiEmailProvider } from './GmailApiProvider.js';
import { SmtpEmailProvider } from './SmtpProvider.js';
import { SendyEmailProvider } from './SendyProvider.js';

let customProviderOverride: EmailProvider | null = null;

export function getEmailProvider(): EmailProvider {
  if (customProviderOverride) {
    return customProviderOverride;
  }
  const env = getEnv();
  if (env.EMAIL_PROVIDER === 'gmail_api') {
    return new GmailApiEmailProvider();
  }
  if (env.EMAIL_PROVIDER === 'sendy') {
    return new SendyEmailProvider();
  }
  return new SmtpEmailProvider();
}

export function setEmailProviderForTests(provider: EmailProvider | null): void {
  customProviderOverride = provider;
}

import { getEnv } from '../../config/env.js';
import type { EmailProvider } from './EmailProvider.js';
import { GmailApiEmailProvider } from './GmailApiProvider.js';
import { SmtpEmailProvider } from './SmtpProvider.js';
import { SendyEmailProvider } from './SendyProvider.js';
import { FallbackEmailProvider } from './FallbackEmailProvider.js';

function createEmailProvider(providerName: 'smtp' | 'gmail_api' | 'sendy'): EmailProvider {
  if (providerName === 'gmail_api') return new GmailApiEmailProvider();
  if (providerName === 'sendy') return new SendyEmailProvider();
  return new SmtpEmailProvider();
}

let customProviderOverride: EmailProvider | null = null;

export function getEmailProvider(): EmailProvider {
  if (customProviderOverride) {
    return customProviderOverride;
  }
  const env = getEnv();
  const primary = createEmailProvider(env.EMAIL_PROVIDER);
  if (!env.EMAIL_FALLBACK_PROVIDER || env.EMAIL_FALLBACK_PROVIDER === env.EMAIL_PROVIDER) {
    return primary;
  }
  const fallback = createEmailProvider(env.EMAIL_FALLBACK_PROVIDER);
  return new FallbackEmailProvider(primary, fallback);
}

export function setEmailProviderForTests(provider: EmailProvider | null): void {
  customProviderOverride = provider;
}

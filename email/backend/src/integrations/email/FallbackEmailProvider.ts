import { logger } from '../../utils/logger.js';
import type { EmailMessage, EmailProvider, EmailSendResult } from './EmailProvider.js';

export class FallbackEmailProvider implements EmailProvider {
  public readonly providerName: string;

  constructor(
    private readonly primary: EmailProvider,
    private readonly fallback: EmailProvider
  ) {
    this.providerName = `${primary.providerName} with ${fallback.providerName} fallback`;
  }

  public async sendEmail(message: EmailMessage): Promise<EmailSendResult> {
    try {
      return await this.primary.sendEmail(message);
    } catch (primaryError) {
      const primaryMessage = primaryError instanceof Error ? primaryError.message : String(primaryError);
      logger.warn('Primary email provider failed; trying configured fallback', {
        primaryProvider: this.primary.providerName,
        fallbackProvider: this.fallback.providerName,
        error: primaryMessage
      });
      try {
        return await this.fallback.sendEmail(message);
      } catch (fallbackError) {
        const fallbackMessage = fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
        throw new Error(
          `${this.primary.providerName} failed (${primaryMessage}); ${this.fallback.providerName} fallback failed (${fallbackMessage})`
        );
      }
    }
  }

  public async verifyConfiguration(): Promise<{ ok: boolean; message: string }> {
    const [primaryCheck, fallbackCheck] = await Promise.all([
      this.primary.verifyConfiguration(),
      this.fallback.verifyConfiguration()
    ]);
    return {
      ok: primaryCheck.ok && fallbackCheck.ok,
      message: `Primary ${this.primary.providerName}: ${primaryCheck.message}. Fallback ${this.fallback.providerName}: ${fallbackCheck.message}.`
    };
  }
}

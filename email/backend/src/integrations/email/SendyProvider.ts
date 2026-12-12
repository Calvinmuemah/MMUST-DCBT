import { randomUUID } from 'node:crypto';
import { getEnv } from '../../config/env.js';
import type { EmailMessage, EmailProvider, EmailSendResult } from './EmailProvider.js';

type SendyResponse = {
  data?: { id?: string | number; attributes?: { job_id?: string | number } };
  jobId?: string | number;
  id?: string | number;
  errors?: Array<{ detail?: string; title?: string }>;
  message?: string;
};

export class SendyEmailProvider implements EmailProvider {
  public readonly providerName = 'sendy';

  public async sendEmail(message: EmailMessage): Promise<EmailSendResult> {
    const env = getEnv();
    if (!env.SENDY_API_KEY) {
      throw new Error('Sendy is not configured. Set SENDY_API_KEY in the environment.');
    }

    const baseUrl = env.SENDY_API_BASE_URL.replace(/\/+$/, '');
    const response = await fetch(`${baseUrl}/api/v1/emails`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.SENDY_API_KEY}`,
        Accept: 'application/vnd.api+json',
        'Content-Type': 'application/vnd.api+json',
        'Idempotency-Key': message.idempotencyKey ?? `sendy-${randomUUID()}`
      },
      body: JSON.stringify({
        data: {
          type: 'emails',
          attributes: {
            from: `${env.EMAIL_FROM_NAME} <${env.SENDY_FROM_EMAIL || env.EMAIL_FROM}>`,
            to: message.to,
            subject: message.subject,
            text: message.text,
            html: message.html
          }
        }
      })
    });

    const responseText = await response.text();
    let result: SendyResponse = {};
    if (responseText) {
      try {
        result = JSON.parse(responseText) as SendyResponse;
      } catch {
        if (response.ok) {
          throw new Error('Sendy returned an unreadable response after accepting the email request.');
        }
      }
    }

    if (!response.ok) {
      const detail = result.errors?.map((error) => error.detail || error.title).filter(Boolean).join('; ');
      throw new Error(detail || result.message || `Sendy request failed with HTTP ${response.status}`);
    }

    const jobId = result.data?.id ?? result.data?.attributes?.job_id ?? result.jobId ?? result.id;
    if (jobId === undefined || jobId === null || String(jobId).length === 0) {
      throw new Error('Sendy accepted the request without returning a job ID.');
    }
    return { messageId: String(jobId) };
  }

  public async verifyConfiguration(): Promise<{ ok: boolean; message: string }> {
    const env = getEnv();
    if (!env.SENDY_API_KEY) {
      return { ok: false, message: 'Set SENDY_API_KEY to use Sendy.' };
    }
    return {
      ok: true,
      message: `Sendy API key and endpoint are configured (${new URL(env.SENDY_API_BASE_URL).host}).`
    };
  }
}

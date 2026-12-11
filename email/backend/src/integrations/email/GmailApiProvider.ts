import { OAuth2Client } from 'google-auth-library';
import { getEnv } from '../../config/env.js';
import type { EmailMessage, EmailProvider, EmailSendResult } from './EmailProvider.js';

function encodeBase64Url(input: string): string {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function buildMimeMessage(params: {
  fromName: string;
  fromEmail: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}): string {
  const boundary = `most_dcbt_${Date.now().toString(36)}`;
  const lines = [
    `From: "${params.fromName.replace(/"/g, '')}" <${params.fromEmail}>`,
    `To: ${params.to}`,
    `Subject: =?UTF-8?B?${Buffer.from(params.subject, 'utf8').toString('base64')}?=`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(params.text, 'utf8').toString('base64'),
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(params.html, 'utf8').toString('base64'),
    '',
    `--${boundary}--`
  ];
  return lines.join('\r\n');
}

export class GmailApiEmailProvider implements EmailProvider {
  public readonly providerName = 'gmail_api';

  private createOAuthClient(): OAuth2Client {
    const env = getEnv();
    if (!env.GMAIL_CLIENT_ID || !env.GMAIL_CLIENT_SECRET || !env.GMAIL_REFRESH_TOKEN) {
      throw new Error(
        'Gmail API OAuth2 credentials are not configured. Set GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, and GMAIL_REFRESH_TOKEN.'
      );
    }
    const client = new OAuth2Client(
      env.GMAIL_CLIENT_ID,
      env.GMAIL_CLIENT_SECRET,
      env.GMAIL_REDIRECT_URI
    );
    client.setCredentials({ refresh_token: env.GMAIL_REFRESH_TOKEN });
    return client;
  }

  public async sendEmail(message: EmailMessage): Promise<EmailSendResult> {
    const env = getEnv();
    const oauth2Client = this.createOAuthClient();
    const tokenRes = await oauth2Client.getAccessToken();
    const accessToken = tokenRes.token;
    if (!accessToken) {
      throw new Error('Failed to acquire Gmail API OAuth2 access token');
    }

    const mime = buildMimeMessage({
      fromName: env.EMAIL_FROM_NAME,
      fromEmail: env.EMAIL_FROM,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html
    });

    const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ raw: encodeBase64Url(mime) })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Gmail API error (${response.status}): ${errorText}`);
    }

    const data = (await response.json()) as { id?: string };
    return { messageId: data.id ?? 'gmail-api-sent' };
  }

  public async verifyConfiguration(): Promise<{ ok: boolean; message: string }> {
    try {
      const oauth2Client = this.createOAuthClient();
      const tokenRes = await oauth2Client.getAccessToken();
      if (!tokenRes.token) {
        return { ok: false, message: 'Unable to obtain Gmail API access token' };
      }
      return { ok: true, message: 'Gmail API OAuth2 token exchange succeeded' };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Gmail API verification failed'
      };
    }
  }
}

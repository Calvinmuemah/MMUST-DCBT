import nodemailer, { Transporter } from 'nodemailer';
import { getEnv } from '../../config/env.js';
import type { EmailMessage, EmailProvider, EmailSendResult } from './EmailProvider.js';

export class SmtpEmailProvider implements EmailProvider {
  public readonly providerName = 'smtp';
  private transporter: Transporter | null = null;

  private getTransporter(): Transporter {
    const env = getEnv();
    if (!env.SMTP_HOST || env.SMTP_HOST === 'smtp.example.com') {
      throw new Error(
        'SMTP provider is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASSWORD in environment.'
      );
    }

    if (!this.transporter) {
      this.transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth:
          env.SMTP_USER && env.SMTP_PASSWORD
            ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD }
            : undefined
      });
    }
    return this.transporter;
  }

  public async sendEmail(message: EmailMessage): Promise<EmailSendResult> {
    const env = getEnv();
    const transporter = this.getTransporter();
    const info = await transporter.sendMail({
      from: `"${env.EMAIL_FROM_NAME}" <${env.EMAIL_FROM}>`,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html
    });
    return { messageId: info.messageId || 'smtp-sent' };
  }

  public async verifyConfiguration(): Promise<{ ok: boolean; message: string }> {
    try {
      const transporter = this.getTransporter();
      await transporter.verify();
      return { ok: true, message: 'SMTP connection verified successfully' };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'SMTP verification failed'
      };
    }
  }
}

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey?: string;
}

export interface EmailSendResult {
  messageId: string;
}

export interface EmailProvider {
  readonly providerName: string;
  sendEmail(message: EmailMessage): Promise<EmailSendResult>;
  verifyConfiguration(): Promise<{ ok: boolean; message: string }>;
}

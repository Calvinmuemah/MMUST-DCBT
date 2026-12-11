import { z } from 'zod';

export const participantTokenParamSchema = z.object({
  token: z.string().trim().min(16, 'Invalid participant access link').max(256)
});

export const participantEmailAccessSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').max(255)
});

export const participantConsentSchema = z.object({
  decision: z.enum(['consented', 'declined'])
});

export const googleFormSubmissionWebhookSchema = z.object({
  questionnaireNumber: z.coerce.number().int().min(1).max(10),
  participantCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{4,32}$/, 'Invalid participant reference code format'),
  googleResponseId: z.string().trim().min(3).max(255),
  submittedAt: z.string().datetime({ offset: true }).or(z.string().datetime())
});

export type GoogleFormSubmissionWebhookInput = z.infer<typeof googleFormSubmissionWebhookSchema>;

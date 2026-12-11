import { z } from 'zod';

const optionalGoogleFormUrl = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Google Form URL must be a valid http(s) URL' }
  );

export const createQuestionnaireSchema = z.object({
  sequenceNumber: z.coerce.number().int().min(1).max(10),
  title: z.string().trim().min(2).max(200),
  googleFormId: z.string().trim().max(200).optional().default(''),
  googleFormUrl: optionalGoogleFormUrl.optional().default(''),
  participantCodeEntryId: z
    .string()
    .trim()
    .refine((v) => v === '' || /^entry\.\d+$/.test(v), {
      message: 'Entry ID must be empty or formatted like entry.123456789'
    })
    .optional()
    .default(''),
  participantCodeQuestion: z.string().trim().min(1).max(200).optional().default('Participant Reference Code'),
  description: z.string().trim().max(2000).optional().default(''),
  instructions: z.string().trim().max(2000).optional().default(''),
  estimatedMinutes: z.coerce.number().int().min(1).max(180).optional().default(10),
  allowEmbed: z.boolean().optional().default(true),
  isActive: z.boolean().optional().default(true),
  confirmImpact: z.boolean().optional().default(false)
});

export const updateQuestionnaireSchema = z.object({
  sequenceNumber: z.coerce.number().int().min(1).max(10).optional(),
  title: z.string().trim().min(2).max(200).optional(),
  googleFormId: z.string().trim().max(200).optional(),
  googleFormUrl: optionalGoogleFormUrl.optional(),
  participantCodeEntryId: z
    .string()
    .trim()
    .refine((v) => v === '' || /^entry\.\d+$/.test(v), {
      message: 'Entry ID must be empty or formatted like entry.123456789'
    })
    .optional(),
  participantCodeQuestion: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  instructions: z.string().trim().max(2000).optional(),
  estimatedMinutes: z.coerce.number().int().min(1).max(180).optional(),
  allowEmbed: z.boolean().optional(),
  isActive: z.boolean().optional(),
  confirmImpact: z.boolean().optional().default(false)
});

export const questionnaireIdParamSchema = z.object({
  id: z.string().uuid('Invalid questionnaire ID')
});

export type CreateQuestionnaireInput = z.infer<typeof createQuestionnaireSchema>;
export type UpdateQuestionnaireInput = z.infer<typeof updateQuestionnaireSchema>;

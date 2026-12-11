import { z } from 'zod';

export const updateSettingsSchema = z.object({
  portalTitle: z.string().trim().min(2).max(160),
  welcomeMessage: z.string().trim().min(10).max(4000),
  estimatedTotalMinutes: z.coerce.number().int().min(1).max(300),
  consentVersion: z.string().trim().min(1).max(60),
  consentTitle: z.string().trim().min(2).max(200),
  consentText: z.string().trim().min(20).max(15000),
  privacyNotice: z.string().trim().min(10).max(6000),
  researchInstitution: z.string().trim().min(2).max(200),
  researchContactName: z.string().trim().min(2).max(160),
  researchContactEmail: z.string().trim().email().max(255),
  researchContactPhone: z.string().trim().min(3).max(60),
  completionMessage: z.string().trim().min(10).max(2000),
  completionNextSteps: z.string().trim().min(5).max(4000),
  withdrawalInstructions: z.string().trim().min(10).max(4000),
  dataRetentionDays: z.coerce.number().int().min(30).max(7300)
});

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;

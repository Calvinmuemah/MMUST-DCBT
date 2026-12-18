import { z } from 'zod';

export const participantProgressStatusSchema = z.enum([
  'all', 'not_started', 'opened', 'started', 'completed', 'incomplete'
]);
export const campaignMessageTypeSchema = z.enum([
  'invitation', 'opened', 'reminder', 'thanks', 'custom'
]);

export const targetFilterSchema = z.object({
  school: z.string().trim().max(160).optional().default(''),
  programme: z.string().trim().max(160).optional().default(''),
  yearOfStudy: z.string().trim().max(40).optional().default(''),
  batchNumber: z.number().int().min(1).optional(),
  batchNumbers: z.array(z.number().int().min(1)).optional(),
  progressStatus: participantProgressStatusSchema.optional().default('all'),
  messageType: campaignMessageTypeSchema.optional(),
  onlyUninvited: z.boolean().optional().default(true),
  onlyIncomplete: z.boolean().optional().default(false)
});

export const createCampaignSchema = z.object({
  name: z.string().trim().min(2).max(160),
  subject: z.string().trim().min(2).max(255),
  bodyTemplate: z.string().trim().min(20).max(10000),
  targetFilter: targetFilterSchema.optional().default({})
});

export const updateCampaignSchema = createCampaignSchema;

export const startCampaignSchema = z.object({
  batchNumbers: z.array(z.number().int().min(1)).optional(),
  allCollections: z.boolean().optional()
}).optional().default({});

export const campaignIdParamSchema = z.object({
  id: z.string().uuid('Invalid campaign ID')
});

export const testEmailSchema = z.object({
  recipientEmail: z.string().trim().email('Valid recipient email is required')
});

export const campaignLogsQuerySchema = z.object({
  status: z.enum(['', 'pending', 'sent', 'failed', 'skipped']).optional().default(''),
  batchNumber: z.coerce.number().int().min(1).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(200).optional().default(50)
});

export const retryFailedCampaignSchema = z.object({
  batchNumbers: z.array(z.number().int().min(1)).min(1).optional(),
  logIds: z.array(z.string().uuid()).min(1).optional()
}).refine((value) => !(value.batchNumbers && value.logIds), {
  message: 'Choose batch collections or specific email rows, not both'
}).optional().default({});

export type TargetFilterInput = z.infer<typeof targetFilterSchema>;
export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;
export type StartCampaignInput = z.infer<typeof startCampaignSchema>;
export type RetryFailedCampaignInput = z.infer<typeof retryFailedCampaignSchema>;
export type CampaignLogsQuery = z.infer<typeof campaignLogsQuerySchema>;

import { z } from 'zod';

export const reportsFilterSchema = z.object({
  school: z.string().trim().max(160).optional().default(''),
  programme: z.string().trim().max(160).optional().default(''),
  yearOfStudy: z.string().trim().max(40).optional().default(''),
  gender: z.string().trim().max(40).optional().default(''),
  invitationStatus: z
    .enum(['', 'not_invited', 'sent', 'failed', 'pending'])
    .optional()
    .default(''),
  completionStatus: z
    .enum(['', 'not_started', 'in_progress', 'completed', 'withdrawn'])
    .optional()
    .default(''),
  dateFrom: z.string().trim().optional().default(''),
  dateTo: z.string().trim().optional().default(''),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(200).optional().default(50)
});

export const reportExportQuerySchema = reportsFilterSchema.extend({
  reportType: z.enum(['tracking', 'contacts']).default('tracking'),
  format: z.enum(['csv', 'xlsx']).default('csv')
});

export type ReportsFilterQuery = z.infer<typeof reportsFilterSchema>;
export type ReportExportQuery = z.infer<typeof reportExportQuerySchema>;

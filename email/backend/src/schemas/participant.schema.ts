import { z } from 'zod';

export const participantListQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(''),
  school: z.string().trim().max(120).optional().default(''),
  programme: z.string().trim().max(120).optional().default(''),
  yearOfStudy: z.string().trim().max(40).optional().default(''),
  invitationStatus: z
    .enum(['', 'not_invited', 'sent', 'failed', 'pending'])
    .optional()
    .default(''),
  completionStatus: z
    .enum(['', 'not_started', 'in_progress', 'completed', 'withdrawn'])
    .optional()
    .default(''),
  sortBy: z
    .enum([
      'participant_code',
      'created_at',
      'last_activity_at',
      'school',
      'year_of_study',
      'completed_count'
    ])
    .optional()
    .default('created_at'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(200).optional().default(25)
});

export const participantIdParamSchema = z.object({
  id: z.string().uuid('Invalid participant ID')
});

export const createSingleParticipantSchema = z.object({
  studentNumber: z.string().trim().min(1, 'Student number is required').max(60),
  fullName: z.string().trim().min(1, 'Full name is required').max(160),
  email: z.string().trim().email('Valid email address is required').max(255),
  phoneNumber: z.string().trim().max(40).optional().nullable(),
  school: z.string().trim().min(1, 'School is required').max(160),
  programme: z.string().trim().min(1, 'Programme is required').max(160),
  yearOfStudy: z.string().trim().min(1, 'Year of study is required').max(40),
  gender: z.string().trim().max(40).optional().nullable()
});

export const importCommitRowSchema = z.object({
  studentNumber: z.string().trim().min(2).max(60),
  fullName: z.string().trim().min(2).max(160),
  email: z.string().trim().email().max(255),
  phoneNumber: z.string().trim().max(40).optional().nullable(),
  school: z.string().trim().min(1).max(160),
  programme: z.string().trim().min(1).max(160),
  batchNumber: z.number().int().min(1).optional().nullable(),
  yearOfStudy: z.string().trim().min(1).max(40),
  gender: z.string().trim().max(40).optional().nullable()
});

export const importCommitSchema = z.object({
  rows: z.array(importCommitRowSchema).min(1).max(5000)
});

export const withdrawParticipantSchema = z.object({
  reason: z.string().trim().min(3).max(500)
});

export type ParticipantListQuery = z.infer<typeof participantListQuerySchema>;
export type CreateSingleParticipantInput = z.infer<typeof createSingleParticipantSchema>;
export type ImportCommitRow = z.infer<typeof importCommitRowSchema>;

import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required'),
  password: z.string().min(1, 'Password is required').max(256)
});

export const createAdminSchema = z.object({
  email: z.string().trim().email(),
  password: z
    .string()
    .min(12, 'Password must be at least 12 characters')
    .max(128),
  fullName: z.string().trim().min(2).max(120),
  role: z.enum(['super_admin', 'research_admin', 'analyst'])
});

export const updateAdminSchema = z.object({
  role: z.enum(['super_admin', 'research_admin', 'analyst']).optional(),
  isActive: z.boolean().optional()
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateAdminInput = z.infer<typeof createAdminSchema>;
export type UpdateAdminInput = z.infer<typeof updateAdminSchema>;

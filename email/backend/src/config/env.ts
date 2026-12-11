import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const booleanFromEnv = z
  .enum(['true', 'false', '1', '0', ''])
  .optional()
  .transform((val) => val === 'true' || val === '1');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  APP_DOMAIN: z.string().min(1).default('mustdisability.com'),
  PUBLIC_PORTAL_URL: z.string().url().default('http://localhost:5173'),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),

  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://most_dcbt_user:most_dcbt_dev_password@localhost:5433/most_dcbt_portal'),
  DB_SSL: booleanFromEnv,

  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters')
    .default('dev-only-jwt-secret-change-me-at-least-32-chars!!'),
  JWT_EXPIRES_IN: z.string().min(1).default('8h'),
  COOKIE_SECURE: booleanFromEnv,
  COOKIE_DOMAIN: z.string().optional().default(''),
  TRUST_PROXY: booleanFromEnv,

  GOOGLE_WEBHOOK_SECRET: z
    .string()
    .min(16, 'GOOGLE_WEBHOOK_SECRET must be at least 16 characters')
    .default('dev-only-google-webhook-secret-change-me'),
  GOOGLE_WEBHOOK_MAX_AGE_SECONDS: z.coerce.number().int().positive().default(300),

  EMAIL_PROVIDER: z.enum(['smtp', 'gmail_api', 'sendy']).default('smtp'),
  EMAIL_FALLBACK_PROVIDER: z.enum(['', 'smtp', 'gmail_api', 'sendy']).default(''),
  EMAIL_FROM: z.string().email().default('research-noreply@example.com'),
  EMAIL_FROM_NAME: z.string().min(1).default('MMUST DCBT Research Team'),
  EMAIL_BATCH_SIZE: z.coerce.number().int().min(1).max(200).default(25),
  EMAIL_BATCH_DELAY_MS: z.coerce.number().int().min(0).max(60000).default(1500),
  EMAIL_DAILY_LIMIT: z.coerce.number().int().min(1).max(10000).default(400),
  EMAIL_MAX_RETRIES: z.coerce.number().int().min(0).max(10).default(3),

  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: booleanFromEnv,
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASSWORD: z.string().optional().default(''),

  SENDY_API_KEY: z.string().optional().default(''),
  SENDY_API_BASE_URL: z.string().url().default('https://usesendy.com'),
  SENDY_FROM_EMAIL: z.string().email().optional().or(z.literal('')).default(''),

  GMAIL_CLIENT_ID: z.string().optional().default(''),
  GMAIL_CLIENT_SECRET: z.string().optional().default(''),
  GMAIL_REDIRECT_URI: z.string().optional().default('https://developers.google.com/oauthplayground'),
  GMAIL_REFRESH_TOKEN: z.string().optional().default(''),

  SEED_ADMIN_EMAIL: z.string().email().default('admin@mustdisability.com'),
  SEED_ADMIN_PASSWORD: z.string().min(12).default('ChangeMe_StrongAdminPass123!'),
  SEED_ADMIN_NAME: z.string().min(1).default('Principal Investigator Admin')
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (!cachedEnv) {
    const parsed = envSchema.safeParse(process.env);
    if (!parsed.success) {
      const issues = parsed.error.issues
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join('; ');
      throw new Error(`Invalid environment configuration: ${issues}`);
    }
    if (
      parsed.data.NODE_ENV === 'production' &&
      (parsed.data.JWT_ACCESS_SECRET.startsWith('dev-only-') ||
        parsed.data.GOOGLE_WEBHOOK_SECRET.startsWith('dev-only-'))
    ) {
      throw new Error('Production environment cannot use development default secrets');
    }
    cachedEnv = parsed.data;
  }
  return cachedEnv;
}

export function resetEnvCacheForTests(): void {
  cachedEnv = null;
}

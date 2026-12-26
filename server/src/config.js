import { z } from 'zod';

const bool = z.enum(['true', 'false']).default('false').transform((v) => v === 'true');
const optional = z.string().trim().optional().transform((v) => v || undefined);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_MINUTES: z.coerce.number().positive().default(15),
  REFRESH_TOKEN_DAYS: z.coerce.number().positive().default(7),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
  CORS_ORIGINS: z.string().default('http://localhost:5173').transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean)),
  APP_URL: z.string().default('http://localhost:5173'),
  RUN_SCHEDULER: bool,
  GEMINI_API_KEY: optional,
  GEMINI_MODEL: z.string().default('gemini-flash-latest'),
  GEMINI_BACKUP_MODEL: z.string().default('gemini-flash-lite-latest'),
  MAKE_WEBHOOK_URL: optional,
  MAKE_WEBHOOK_TOKEN: optional,
  MAKE_DRY_RUN: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  MAKE_TEST_RECIPIENT: optional,
  WHATSAPP_ENABLED: bool,
  WHATSAPP_TEST_PHONE: optional,
  AUTOMATION_API_KEY: optional,
  UPLOAD_DIR: optional,
  STORAGE_PROVIDER: z.enum(['local', 'cloudinary']).default('local'),
  CLOUDINARY_CLOUD_NAME: optional,
  CLOUDINARY_API_KEY: optional,
  CLOUDINARY_API_SECRET: optional,
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Names and reasons only: never echo values.
  console.error('Invalid environment:', parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
  process.exit(1);
}
export const config = parsed.data;
export const isProd = config.NODE_ENV === 'production';

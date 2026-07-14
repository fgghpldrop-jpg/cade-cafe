import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  API_PORT: z.coerce.number().default(3001),
  API_URL: z.string().url().default('http://localhost:3001'),
  CORS_ORIGIN: z.string().optional(),
  S3_ENDPOINT: z.string().optional(),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  S3_BUCKET: z.string().default('cade-uploads'),
  S3_REGION: z.string().default('us-east-1'),
  OPLATI_WEBHOOK_SECRET: z.string().optional(),
  SMS_BY_API_KEY: z.string().optional(),
  SMS_BY_ALPHA_NAME_ID: z.string().optional(),
  FISCAL_PROVIDER: z.string().default('mock'),
  THROTTLE_TTL: z.coerce.number().default(60000),
  THROTTLE_LIMIT: z.coerce.number().default(100),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const isDev = config.NODE_ENV !== 'production';
  const parsed = envSchema.safeParse(config);

  if (!parsed.success) {
    const missing = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
    if (isDev && !config.JWT_SECRET) {
      console.warn('[config] Using dev JWT secrets — set JWT_SECRET in production');
      return envSchema.parse({
        ...config,
        JWT_SECRET: 'dev-jwt-secret-change-me-in-production-32chars',
        JWT_REFRESH_SECRET: 'dev-refresh-secret-change-me-in-production-32',
      });
    }
    throw new Error(`Environment validation failed:\n${missing}`);
  }

  return parsed.data;
}

import { Global, Module } from '@nestjs/common';
import { z } from 'zod';
import { AppConfigService } from './app-config.service';

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().min(1, 'REDIS_URL is required'),
  REDIS_QUEUE_DB: z.coerce.number().int().min(0).default(0),
  REDIS_CACHE_DB: z.coerce.number().int().min(0).default(1),
  GOOGLE_MAPS_API_KEY: z.string().min(1, 'GOOGLE_MAPS_API_KEY is required'),
  ANTHROPIC_API_KEY: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  APP_BASE_URL: z.string().url('APP_BASE_URL must be a valid URL'),
  API_BASE_URL: z.string().url('API_BASE_URL must be a valid URL'),
  SCORE_VERSION: z.string().default('v1.0'),
  BYPASS_TURNSTILE: z
    .string()
    .transform((v) => v === 'true' || v === '1')
    .default('false'),
  PORT: z.coerce.number().int().default(3000),
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function validateEnv(env: Record<string, unknown>): AppEnv {
  const result = EnvSchema.safeParse(env);
  if (!result.success) {
    const errors = result.error.errors
      .map((e) => `  ${e.path.join('.')}: ${e.message}`)
      .join('\n');
    throw new Error(`Environment validation failed:\n${errors}\n\nCheck your .env file.`);
  }
  return result.data;
}

@Global()
@Module({
  providers: [AppConfigService],
  exports: [AppConfigService],
})
export class ConfigModule {
  static forRoot() {
    return {
      module: ConfigModule,
      providers: [AppConfigService],
      exports: [AppConfigService],
    };
  }
}

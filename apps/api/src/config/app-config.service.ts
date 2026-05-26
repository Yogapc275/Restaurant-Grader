import { Injectable } from '@nestjs/common';
import { validateEnv, AppEnv } from './config.module';

@Injectable()
export class AppConfigService {
  private readonly env: AppEnv;

  constructor() {
    this.env = validateEnv(process.env as Record<string, unknown>);
  }

  get databaseUrl(): string {
    return this.env.DATABASE_URL;
  }

  get redisUrl(): string {
    return this.env.REDIS_URL;
  }

  get redisQueueDb(): number {
    return this.env.REDIS_QUEUE_DB;
  }

  get redisCacheDb(): number {
    return this.env.REDIS_CACHE_DB;
  }

  get googleMapsApiKey(): string {
    return this.env.GOOGLE_MAPS_API_KEY;
  }

  get anthropicApiKey(): string | undefined {
    return this.env.ANTHROPIC_API_KEY;
  }

  get groqApiKey(): string | undefined {
    return this.env.GROQ_API_KEY;
  }

  get nodeEnv(): string {
    return this.env.NODE_ENV;
  }

  get logLevel(): string {
    return this.env.LOG_LEVEL;
  }

  get appBaseUrl(): string {
    return this.env.APP_BASE_URL;
  }

  get apiBaseUrl(): string {
    return this.env.API_BASE_URL;
  }

  get scoreVersion(): string {
    return this.env.SCORE_VERSION;
  }

  get bypassTurnstile(): boolean {
    return this.env.BYPASS_TURNSTILE;
  }

  get port(): number {
    return this.env.PORT;
  }

  get isProduction(): boolean {
    return this.env.NODE_ENV === 'production';
  }

  get isDevelopment(): boolean {
    return this.env.NODE_ENV === 'development';
  }
}

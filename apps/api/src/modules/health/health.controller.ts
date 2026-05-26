import { Controller, Get, HttpCode, HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../db/prisma.service';
import { CacheRedisService } from '../../common/cache-redis.service';

@Controller()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheRedisService,
  ) {}

  @Get('health')
  @HttpCode(HttpStatus.OK)
  health() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Get('ready')
  async ready() {
    const results = { db: 'unknown', redis: 'unknown' };

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      results.db = 'ok';
    } catch {
      results.db = 'error';
    }

    try {
      await this.cache.get('__ping__');
      results.redis = 'ok';
    } catch {
      results.redis = 'error';
    }

    if (results.db !== 'ok' || results.redis !== 'ok') {
      throw new ServiceUnavailableException(results);
    }

    return results;
  }
}

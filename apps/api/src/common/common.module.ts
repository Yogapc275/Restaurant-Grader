import { Global, Module } from '@nestjs/common';
import { RedisPubSubService } from './redis-pubsub.service';
import { CacheRedisService } from './cache-redis.service';

@Global()
@Module({
  providers: [RedisPubSubService, CacheRedisService],
  exports: [RedisPubSubService, CacheRedisService],
})
export class CommonModule {}

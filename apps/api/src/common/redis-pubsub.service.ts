import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { AppConfigService } from '../config/app-config.service';

@Injectable()
export class RedisPubSubService implements OnModuleDestroy {
  private publisher: Redis;
  private subscribers = new Map<string, Redis>();

  constructor(private readonly config: AppConfigService) {
    this.publisher = new Redis(config.redisUrl, {
      db: config.redisCacheDb,
      maxRetriesPerRequest: 0,
      lazyConnect: false,
    });
  }

  async publish(channel: string, message: string): Promise<void> {
    await this.publisher.publish(channel, message);
  }

  subscribe(channel: string, handler: (message: string) => void): () => void {
    const sub = new Redis(this.config.redisUrl, {
      db: this.config.redisCacheDb,
      maxRetriesPerRequest: 0,
    });

    sub.subscribe(channel);
    sub.on('message', (ch: string, msg: string) => {
      if (ch === channel) handler(msg);
    });

    const key = `${channel}:${Date.now()}:${Math.random()}`;
    this.subscribers.set(key, sub);

    return () => {
      sub.unsubscribe(channel);
      sub.disconnect();
      this.subscribers.delete(key);
    };
  }

  async onModuleDestroy() {
    this.publisher.disconnect();
    for (const sub of this.subscribers.values()) {
      sub.disconnect();
    }
    this.subscribers.clear();
  }
}

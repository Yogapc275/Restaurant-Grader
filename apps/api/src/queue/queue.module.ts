import { Global, Module } from '@nestjs/common';
import { Queue, QueueOptions } from 'bullmq';
import { AppConfigService } from '../config/app-config.service';

export const QUEUE_NAMES = {
  SCAN_ORCHESTRATOR: 'scan-orchestrator',
  AGGREGATOR: 'aggregator',
} as const;

export const SCAN_QUEUE = 'SCAN_QUEUE';
export const AGGREGATOR_QUEUE = 'AGGREGATOR_QUEUE';

@Global()
@Module({
  providers: [
    {
      provide: SCAN_QUEUE,
      useFactory: (config: AppConfigService): Queue => {
        const opts: QueueOptions = {
          connection: {
            url: config.redisUrl,
            db: config.redisQueueDb,
            maxRetriesPerRequest: 0,
          },
        };
        return new Queue(QUEUE_NAMES.SCAN_ORCHESTRATOR, opts);
      },
      inject: [AppConfigService],
    },
    {
      provide: AGGREGATOR_QUEUE,
      useFactory: (config: AppConfigService): Queue => {
        const opts: QueueOptions = {
          connection: {
            url: config.redisUrl,
            db: config.redisQueueDb,
            maxRetriesPerRequest: 0,
          },
        };
        return new Queue(QUEUE_NAMES.AGGREGATOR, opts);
      },
      inject: [AppConfigService],
    },
  ],
  exports: [SCAN_QUEUE, AGGREGATOR_QUEUE],
})
export class QueueModule {}

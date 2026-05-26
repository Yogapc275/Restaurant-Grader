import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { Worker } from 'bullmq';
import { WorkerModule } from './worker.module';
import { AppConfigService } from './config/app-config.service';
import { GbpAnalyzer } from './modules/analyzers/gbp/gbp.analyzer';
import { AggregatorService } from './modules/aggregator/aggregator.service';
import { QUEUE_NAMES } from './queue/queue.module';
import type { GbpJobData } from './modules/analyzers/gbp/gbp.analyzer';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    bufferLogs: true,
  });

  app.useLogger(app.get(Logger));

  const config = app.get(AppConfigService);
  const gbpAnalyzer = app.get(GbpAnalyzer);
  const aggregatorService = app.get(AggregatorService);

  const redisConnection = {
    url: config.redisUrl,
    db: config.redisQueueDb,
    maxRetriesPerRequest: 0,
  };

  const scanWorker = new Worker(
    QUEUE_NAMES.SCAN_ORCHESTRATOR,
    async (job) => {
      if (job.name === 'run-analyzer' && job.data.analyzer === 'gbp') {
        await gbpAnalyzer.process(job as Parameters<typeof gbpAnalyzer.process>[0] & { data: GbpJobData });
      }
    },
    {
      connection: redisConnection,
      concurrency: 5,
    },
  );

  const aggregatorWorker = new Worker(
    QUEUE_NAMES.AGGREGATOR,
    async (job) => {
      if (job.name === 'aggregate') {
        await aggregatorService.aggregate(job.data.scanId as string);
      }
    },
    {
      connection: redisConnection,
      concurrency: 3,
    },
  );

  scanWorker.on('failed', (job, err) => {
    app.get(Logger).error(`Scan job ${job?.id} failed: ${err.message}`);
  });

  aggregatorWorker.on('failed', (job, err) => {
    app.get(Logger).error(`Aggregator job ${job?.id} failed: ${err.message}`);
  });

  app.get(Logger).log('Worker ready, listening on scan-orchestrator and aggregator queues');

  process.on('SIGTERM', async () => {
    await scanWorker.close();
    await aggregatorWorker.close();
    await app.close();
    process.exit(0);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start worker:', err);
  process.exit(1);
});

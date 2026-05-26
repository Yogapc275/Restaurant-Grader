import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { ConfigModule } from './config/config.module';
import { AppConfigService } from './config/app-config.service';
import { DbModule } from './db/db.module';
import { CommonModule } from './common/common.module';
import { QueueModule } from './queue/queue.module';
import { ClientsModule } from './modules/clients/clients.module';
import { AnalyzersModule } from './modules/analyzers/analyzers.module';
import { AggregatorModule } from './modules/aggregator/aggregator.module';

@Module({
  imports: [
    ConfigModule,
    LoggerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        pinoHttp: {
          level: config.logLevel,
          transport: config.isDevelopment ? { target: 'pino-pretty' } : undefined,
        },
      }),
    }),
    DbModule,
    CommonModule,
    QueueModule,
    ClientsModule,
    AnalyzersModule,
    AggregatorModule,
  ],
})
export class WorkerModule {}

import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { ConfigModule } from './config/config.module';
import { AppConfigService } from './config/app-config.service';
import { DbModule } from './db/db.module';
import { CommonModule } from './common/common.module';
import { QueueModule } from './queue/queue.module';
import { HealthModule } from './modules/health/health.module';
import { ResolverModule } from './modules/resolver/resolver.module';
import { ScansModule } from './modules/scans/scans.module';
import { ClientsModule } from './modules/clients/clients.module';
import { AnalyzersModule } from './modules/analyzers/analyzers.module';

@Module({
  imports: [
    ConfigModule,
    LoggerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        pinoHttp: {
          level: config.logLevel,
          transport: config.isDevelopment ? { target: 'pino-pretty' } : undefined,
          redact: ['req.headers.authorization', 'req.headers.cookie'],
        },
      }),
    }),
    DbModule,
    CommonModule,
    QueueModule,
    ClientsModule,
    AnalyzersModule,
    HealthModule,
    ResolverModule,
    ScansModule,
  ],
})
export class AppModule {}

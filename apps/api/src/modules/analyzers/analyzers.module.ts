import { Module } from '@nestjs/common';
import { GbpAnalyzer } from './gbp/gbp.analyzer';
import { ClientsModule } from '../clients/clients.module';

@Module({
  imports: [ClientsModule],
  providers: [GbpAnalyzer],
  exports: [GbpAnalyzer],
})
export class AnalyzersModule {}

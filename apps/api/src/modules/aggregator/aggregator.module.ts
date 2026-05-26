import { Module } from '@nestjs/common';
import { AggregatorService } from './aggregator.service';
import { ClientsModule } from '../clients/clients.module';

@Module({
  imports: [ClientsModule],
  providers: [AggregatorService],
  exports: [AggregatorService],
})
export class AggregatorModule {}

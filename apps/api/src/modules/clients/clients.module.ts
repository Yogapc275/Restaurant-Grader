import { Module } from '@nestjs/common';
import { GooglePlacesClient } from './google-places.client';
import { PlaceCacheService } from './place-cache.service';
import { AnthropicClient } from './anthropic.client';

@Module({
  providers: [GooglePlacesClient, PlaceCacheService, AnthropicClient],
  exports: [GooglePlacesClient, PlaceCacheService, AnthropicClient],
})
export class ClientsModule {}

import { Injectable, Logger } from '@nestjs/common';
import { GooglePlacesClient } from '../clients/google-places.client';
import { CacheRedisService } from '../../common/cache-redis.service';
import type { PlaceCandidate } from '@restaurant-grader/shared';

const RESOLVE_CACHE_TTL = 60 * 60;

function slugifyForKey(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

@Injectable()
export class ResolverService {
  private readonly logger = new Logger(ResolverService.name);

  constructor(
    private readonly placesClient: GooglePlacesClient,
    private readonly cache: CacheRedisService,
  ) {}

  async resolve(query: string, city: string): Promise<PlaceCandidate[]> {
    const cacheKey = `resolve:${slugifyForKey(query)}:${slugifyForKey(city)}`;
    const cached = await this.cache.get(cacheKey);

    if (cached) {
      this.logger.log(`Resolve cache hit for query="${query}" city="${city}"`);
      return JSON.parse(cached) as PlaceCandidate[];
    }

    this.logger.log(`Resolve cache miss, calling Google Places for query="${query}" city="${city}"`);
    const results = await this.placesClient.textSearch(query, city);

    await this.cache.set(cacheKey, JSON.stringify(results), RESOLVE_CACHE_TTL);
    return results;
  }
}

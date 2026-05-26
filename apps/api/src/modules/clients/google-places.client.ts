import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service';
import { PlaceCandidate } from '@restaurant-grader/shared';
import {
  GooglePlaceDetail,
  GooglePlacesAuthError,
  GooglePlacesNotFoundError,
  GooglePlacesRateLimitError,
  GooglePlacesTransientError,
} from './google-places.types';

const BASE_URL = 'https://places.googleapis.com/v1';
const TEXT_SEARCH_FIELD_MASK =
  'places.id,places.displayName,places.formattedAddress,places.photos,places.rating,places.userRatingCount';
const DETAILS_FIELD_MASK = [
  'id',
  'displayName',
  'formattedAddress',
  'location',
  'regularOpeningHours',
  'photos',
  'rating',
  'userRatingCount',
  'websiteUri',
  'nationalPhoneNumber',
  'priceLevel',
  'editorialSummary',
  'primaryType',
  'servesBreakfast',
  'servesLunch',
  'servesDinner',
  'reservable',
  'delivery',
  'takeout',
  'dineIn',
  'businessStatus',
].join(',');

@Injectable()
export class GooglePlacesClient {
  private readonly logger = new Logger(GooglePlacesClient.name);

  constructor(private readonly config: AppConfigService) {}

  async textSearch(query: string, city: string): Promise<PlaceCandidate[]> {
    const body = {
      textQuery: `${query} ${city}`,
      includedType: 'restaurant',
      maxResultCount: 5,
    };

    const data = await this.request<{ places?: Array<Record<string, unknown>> }>(
      '/places:searchText',
      {
        method: 'POST',
        body: JSON.stringify(body),
        fieldMask: TEXT_SEARCH_FIELD_MASK,
      },
    );

    if (!data.places) return [];

    return data.places.map((p) => {
      const displayName = p.displayName as { text?: string } | undefined;
      const photos = p.photos as Array<{ name?: string }> | undefined;
      return {
        placeId: p.id as string,
        displayName: displayName?.text ?? 'Unknown',
        formattedAddress: (p.formattedAddress as string) ?? '',
        rating: p.rating as number | undefined,
        userRatingCount: p.userRatingCount as number | undefined,
        photoName: photos?.[0]?.name,
      };
    });
  }

  async getPlaceDetails(placeId: string): Promise<GooglePlaceDetail> {
    const data = await this.request<GooglePlaceDetail>(`/places/${placeId}`, {
      method: 'GET',
      fieldMask: DETAILS_FIELD_MASK,
    });
    return data;
  }

  private async request<T>(
    path: string,
    opts: { method: 'GET' | 'POST'; body?: string; fieldMask: string },
    attempt = 1,
  ): Promise<T> {
    const url = `${BASE_URL}${path}`;
    const headers: Record<string, string> = {
      'X-Goog-Api-Key': this.config.googleMapsApiKey,
      'X-Goog-FieldMask': opts.fieldMask,
      'Content-Type': 'application/json',
    };

    let response: Response;
    try {
      response = await fetch(url, {
        method: opts.method,
        headers,
        body: opts.body,
      });
    } catch (err) {
      if (attempt < 3) {
        await this.delay(200 * Math.pow(2, attempt - 1));
        return this.request<T>(path, opts, attempt + 1);
      }
      throw new GooglePlacesTransientError(`Network error: ${(err as Error).message}`);
    }

    if (response.status === 429) {
      const retryAfter = response.headers.get('Retry-After');
      const wait = retryAfter ? parseInt(retryAfter, 10) * 1000 : 60_000;
      this.logger.warn(`Rate limited by Google Places API, waiting ${wait}ms`);
      await this.delay(wait);
      throw new GooglePlacesRateLimitError();
    }

    if (response.status === 401 || response.status === 403) {
      throw new GooglePlacesAuthError();
    }

    if (response.status === 404) {
      throw new GooglePlacesNotFoundError();
    }

    if (response.status >= 500) {
      if (attempt < 3) {
        await this.delay(200 * Math.pow(2, attempt - 1));
        return this.request<T>(path, opts, attempt + 1);
      }
      throw new GooglePlacesTransientError(`Server error: ${response.status}`);
    }

    if (!response.ok) {
      const body = await response.text();
      throw new GooglePlacesTransientError(`Unexpected status ${response.status}: ${body}`);
    }

    return response.json() as Promise<T>;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

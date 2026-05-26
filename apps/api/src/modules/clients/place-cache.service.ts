import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../db/prisma.service';
import { GooglePlaceDetail } from './google-places.types';

const CACHE_TTL_HOURS = 24;

@Injectable()
export class PlaceCacheService {
  constructor(private readonly prisma: PrismaService) {}

  async get(placeId: string, source: string): Promise<GooglePlaceDetail | null> {
    const entry = await this.prisma.placeCache.findUnique({
      where: { placeId_source: { placeId, source } },
    });

    if (!entry) return null;
    if (entry.expiresAt < new Date()) return null;

    return entry.payload as unknown as GooglePlaceDetail;
  }

  async set(placeId: string, source: string, payload: GooglePlaceDetail): Promise<void> {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + CACHE_TTL_HOURS * 60 * 60 * 1000);

    await this.prisma.placeCache.upsert({
      where: { placeId_source: { placeId, source } },
      update: { payload: payload as object, fetchedAt: now, expiresAt },
      create: { placeId, source, payload: payload as object, fetchedAt: now, expiresAt },
    });
  }
}

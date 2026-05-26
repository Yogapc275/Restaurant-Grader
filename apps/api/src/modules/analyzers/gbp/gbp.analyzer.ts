import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../../db/prisma.service';
import { GooglePlacesClient } from '../../clients/google-places.client';
import { PlaceCacheService } from '../../clients/place-cache.service';
import { RedisPubSubService } from '../../../common/redis-pubsub.service';
import { runAllGbpRules } from './gbp.findings';
import { computeGbpScore } from '../../scoring/scoring.weights';
import {
  GooglePlacesAuthError,
  GooglePlacesNotFoundError,
  GooglePlacesRateLimitError,
} from '../../clients/google-places.types';
import type { ScanProgressEvent } from '@restaurant-grader/shared';

export interface GbpJobData {
  scanId: string;
  placeId: string;
  analyzer: 'gbp';
}

const PLACES_COST_USD_CENTS = 2;

@Injectable()
export class GbpAnalyzer {
  private readonly logger = new Logger(GbpAnalyzer.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly placesClient: GooglePlacesClient,
    private readonly placeCache: PlaceCacheService,
    private readonly pubsub: RedisPubSubService,
  ) {}

  async process(job: Job<GbpJobData>): Promise<void> {
    const { scanId, placeId } = job.data;

    await this.prisma.scanAnalyzerRun.update({
      where: { scanId_analyzer: { scanId, analyzer: 'gbp' } },
      data: { status: 'running', startedAt: new Date() },
    });

    await this.pubsub.publish(
      `scan:${scanId}`,
      JSON.stringify({
        type: 'analyzer_started',
        analyzer: 'gbp',
        scanId,
        timestamp: new Date().toISOString(),
      } satisfies ScanProgressEvent),
    );

    await this.prisma.scan.update({
      where: { id: scanId },
      data: { status: 'running', startedAt: new Date() },
    });

    try {
      let place = await this.placeCache.get(placeId, 'google');
      let costCents = 0;

      if (place) {
        this.logger.log(`GBP cache hit for placeId=${placeId}`);
      } else {
        this.logger.log(`GBP cache miss for placeId=${placeId}, fetching from API`);
        place = await this.placesClient.getPlaceDetails(placeId);
        await this.placeCache.set(placeId, 'google', place);
        costCents = PLACES_COST_USD_CENTS;
      }

      const findings = runAllGbpRules(place);
      const gbpScore = computeGbpScore(findings.map((f) => f.code));

      if (findings.length > 0) {
        await this.prisma.scanFinding.createMany({
          data: findings.map((f) => ({
            scanId,
            severity: f.severity,
            category: f.category,
            code: f.code,
            title: f.title,
            recommendation: f.recommendation,
            estimatedImpactUsdMonthly: f.estimatedImpactUsdMonthly ?? null,
          })),
        });
      }

      await this.prisma.scanAnalyzerRun.update({
        where: { scanId_analyzer: { scanId, analyzer: 'gbp' } },
        data: {
          status: 'completed',
          completedAt: new Date(),
          rawPayload: place as object,
          costUsdCents: costCents,
        },
      });

      await this.prisma.scan.update({
        where: { id: scanId },
        data: { gbpScore },
      });

      await this.pubsub.publish(
        `scan:${scanId}`,
        JSON.stringify({
          type: 'analyzer_completed',
          analyzer: 'gbp',
          scanId,
          timestamp: new Date().toISOString(),
          data: { score: gbpScore },
        } satisfies ScanProgressEvent),
      );

      this.logger.log(`GBP analyzer completed for scan=${scanId}, score=${gbpScore}`);
    } catch (err) {
      const errorMessage = this.categorizeError(err);

      await this.prisma.scanAnalyzerRun.update({
        where: { scanId_analyzer: { scanId, analyzer: 'gbp' } },
        data: { status: 'failed', completedAt: new Date(), errorMessage },
      });

      await this.pubsub.publish(
        `scan:${scanId}`,
        JSON.stringify({
          type: 'analyzer_failed',
          analyzer: 'gbp',
          scanId,
          timestamp: new Date().toISOString(),
          data: { error: errorMessage },
        } satisfies ScanProgressEvent),
      );

      if (err instanceof GooglePlacesRateLimitError) {
        throw err;
      }
    }
  }

  private categorizeError(err: unknown): string {
    if (err instanceof GooglePlacesRateLimitError) return 'rate_limited';
    if (err instanceof GooglePlacesAuthError) return 'auth_error';
    if (err instanceof GooglePlacesNotFoundError) return 'place_not_found';
    return (err as Error).message ?? 'unknown_error';
  }
}

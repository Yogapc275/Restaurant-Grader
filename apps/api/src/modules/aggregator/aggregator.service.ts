import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../db/prisma.service';
import { RedisPubSubService } from '../../common/redis-pubsub.service';
import { CacheRedisService } from '../../common/cache-redis.service';
import { AnthropicClient } from '../clients/anthropic.client';
import { computeOverallScore } from '../scoring/scoring.weights';
import { scoreToGrade } from '@restaurant-grader/shared';
import type { ScanProgressEvent } from '@restaurant-grader/shared';
import { createHash } from 'crypto';
import slugify from 'slugify';

const AGGREGATOR_LOCK_TTL = 120;
const SCAN_TIMEOUT_MS = 90_000;

@Injectable()
export class AggregatorService {
  private readonly logger = new Logger(AggregatorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pubsub: RedisPubSubService,
    private readonly cache: CacheRedisService,
    private readonly anthropic: AnthropicClient,
  ) {}

  async aggregate(scanId: string): Promise<void> {
    const locked = await this.cache.setNx(`agg:lock:${scanId}`, '1', AGGREGATOR_LOCK_TTL);
    if (!locked) {
      this.logger.log(`Aggregator already running for scan=${scanId}, skipping`);
      return;
    }

    try {
      const scan = await this.prisma.scan.findUniqueOrThrow({
        where: { id: scanId },
        include: { analyzerRuns: true, findings: true },
      });

      if (scan.status === 'completed' || scan.status === 'failed') {
        this.logger.log(`Scan ${scanId} already in terminal state: ${scan.status}`);
        return;
      }

      const now = new Date();
      const scanAge = scan.startedAt ? now.getTime() - scan.startedAt.getTime() : 0;
      const isTimedOut = scanAge > SCAN_TIMEOUT_MS;

      for (const run of scan.analyzerRuns) {
        if ((run.status === 'running' || run.status === 'pending') && isTimedOut) {
          await this.prisma.scanAnalyzerRun.update({
            where: { id: run.id },
            data: { status: 'timeout', completedAt: now },
          });
        }
      }

      const updatedRuns = await this.prisma.scanAnalyzerRun.findMany({
        where: { scanId },
      });

      const allTerminal = updatedRuns.every(
        (r) => r.status === 'completed' || r.status === 'failed' || r.status === 'timeout',
      );

      if (!allTerminal && !isTimedOut) {
        this.logger.log(`Not all analyzers terminal for scan=${scanId}, skipping aggregation`);
        await this.cache.del(`agg:lock:${scanId}`);
        return;
      }

      const completedRuns = updatedRuns.filter((r) => r.status === 'completed');
      const failedRuns = updatedRuns.filter(
        (r) => r.status === 'failed' || r.status === 'timeout',
      );

      let finalStatus: 'completed' | 'partial' | 'failed';
      if (completedRuns.length === updatedRuns.length) {
        finalStatus = 'completed';
      } else if (completedRuns.length > 0) {
        finalStatus = 'partial';
      } else {
        finalStatus = 'failed';
      }

      const gbpRun = updatedRuns.find((r) => r.analyzer === 'gbp' && r.status === 'completed');
      const overallScore = computeOverallScore({
        gbp: scan.gbpScore ?? undefined,
      });

      const grade = scoreToGrade(overallScore);

      let restaurantName = 'Unknown Restaurant';
      let city = '';
      if (gbpRun?.rawPayload) {
        const payload = gbpRun.rawPayload as Record<string, unknown>;
        const displayName = payload.displayName as { text?: string } | undefined;
        restaurantName = displayName?.text ?? restaurantName;
        const address = payload.formattedAddress as string | undefined;
        if (address) {
          const parts = address.split(',');
          city = parts.length >= 2 ? parts[parts.length - 2].trim() : '';
        }
      }

      const criticalFindings = scan.findings
        .filter((f) => f.severity === 'critical')
        .map((f) => f.title);
      const warningFindings = scan.findings
        .filter((f) => f.severity === 'warning')
        .map((f) => f.title);

      const narrativeResult = await this.anthropic.generateNarrative({
        restaurantName,
        city,
        overallScore,
        grade,
        gbpScore: scan.gbpScore ?? undefined,
        criticalFindings,
        warningFindings,
      });

      const narrativeMd = `## ${narrativeResult.headline}\n\n${narrativeResult.narrative}`;

      const shareSlug = await this.generateUniqueSlug(restaurantName, city);

      await this.prisma.scan.update({
        where: { id: scanId },
        data: {
          status: finalStatus,
          overallScore,
          narrativeMd,
          shareSlug,
          completedAt: now,
        },
      });

      await this.pubsub.publish(
        `scan:${scanId}`,
        JSON.stringify({
          type: 'scan_completed',
          scanId,
          timestamp: now.toISOString(),
          data: {
            slug: shareSlug,
            overallScore,
            grade,
            status: finalStatus,
            failedAnalyzers: failedRuns.map((r) => r.analyzer),
          },
        } satisfies ScanProgressEvent),
      );

      this.logger.log(
        `Aggregation complete for scan=${scanId}, status=${finalStatus}, score=${overallScore}, slug=${shareSlug}`,
      );
    } catch (err) {
      this.logger.error(`Aggregation failed for scan=${scanId}`, err);
      await this.cache.del(`agg:lock:${scanId}`);
      throw err;
    }
  }

  private async generateUniqueSlug(name: string, city: string): Promise<string> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const base = slugify(`${name} ${city}`, { lower: true, strict: true }).slice(0, 50);
      const hash = createHash('sha256')
        .update(`${name}${city}${Date.now()}${attempt}`)
        .digest('hex')
        .slice(0, 4);
      const slug = `${base}-${hash}`;

      const existing = await this.prisma.scan.findUnique({ where: { shareSlug: slug } });
      if (!existing) return slug;
    }

    return `scan-${createHash('sha256').update(`${name}${Date.now()}`).digest('hex').slice(0, 8)}`;
  }
}

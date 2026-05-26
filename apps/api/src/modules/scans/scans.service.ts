import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Queue } from 'bullmq';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../db/prisma.service';
import { AppConfigService } from '../../config/app-config.service';
import { SCAN_QUEUE, AGGREGATOR_QUEUE } from '../../queue/queue.module';
import type { ScanDto } from '@restaurant-grader/shared';

type ScanWithRelations = Prisma.ScanGetPayload<{
  include: {
    analyzerRuns: true;
    findings: true;
  };
}>;

@Injectable()
export class ScansService {
  private readonly logger = new Logger(ScansService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    @Inject(SCAN_QUEUE) private readonly scanQueue: Queue,
    @Inject(AGGREGATOR_QUEUE) private readonly aggregatorQueue: Queue,
  ) {}

  async create(placeId: string, email?: string, ip?: string): Promise<{ scanId: string }> {
    const scan = await this.prisma.scan.create({
      data: {
        placeId,
        status: 'pending',
        scoreVersion: this.config.scoreVersion,
        submittedByEmail: email ?? null,
        submittedByIp: ip ?? null,
        analyzerRuns: {
          create: [{ analyzer: 'gbp', status: 'pending' }],
        },
      },
    });

    await this.scanQueue.add(
      'run-analyzer',
      { scanId: scan.id, placeId, analyzer: 'gbp' },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: 100,
        removeOnFail: 100,
      },
    );

    await this.aggregatorQueue.add(
      'aggregate',
      { scanId: scan.id },
      {
        delay: 90_000,
        attempts: 1,
        removeOnComplete: 100,
        removeOnFail: 100,
        jobId: `agg-timeout-${scan.id}`,
      },
    );

    this.logger.log(`Created scan=${scan.id} for placeId=${placeId}`);
    return { scanId: scan.id };
  }

  async findById(id: string): Promise<ScanDto> {
    const scan = await this.prisma.scan.findUnique({
      where: { id },
      include: {
        analyzerRuns: { orderBy: { createdAt: 'asc' } },
        findings: { orderBy: [{ severity: 'asc' }, { createdAt: 'asc' }] },
      },
    });

    if (!scan) throw new NotFoundException(`Scan ${id} not found`);

    return this.toDto(scan);
  }

  async findBySlug(slug: string): Promise<ScanDto | null> {
    const scan = await this.prisma.scan.findUnique({
      where: { shareSlug: slug },
      include: {
        analyzerRuns: { orderBy: { createdAt: 'asc' } },
        findings: { orderBy: [{ severity: 'asc' }, { createdAt: 'asc' }] },
      },
    });

    if (!scan) return null;
    return this.toDto(scan);
  }

  private toDto(scan: ScanWithRelations): ScanDto {
    return {
      id: scan.id,
      placeId: scan.placeId,
      status: scan.status as ScanDto['status'],
      scoreVersion: scan.scoreVersion,
      overallScore: scan.overallScore ?? undefined,
      gbpScore: scan.gbpScore ?? undefined,
      reviewsScore: scan.reviewsScore ?? undefined,
      seoScore: scan.seoScore ?? undefined,
      orderingScore: scan.orderingScore ?? undefined,
      shareSlug: scan.shareSlug ?? undefined,
      startedAt: scan.startedAt?.toISOString(),
      completedAt: scan.completedAt?.toISOString(),
      narrativeMd: scan.narrativeMd ?? undefined,
      createdAt: scan.createdAt.toISOString(),
      analyzerRuns: scan.analyzerRuns.map((r: ScanWithRelations['analyzerRuns'][number]) => ({
        id: r.id,
        analyzer: r.analyzer as 'gbp' | 'reviews' | 'competitors' | 'website' | 'seo' | 'ordering',
        status: r.status as 'pending' | 'running' | 'completed' | 'failed' | 'timeout',
        startedAt: r.startedAt?.toISOString(),
        completedAt: r.completedAt?.toISOString(),
        errorMessage: r.errorMessage ?? undefined,
        costUsdCents: r.costUsdCents,
      })),
      findings: scan.findings.map((f: ScanWithRelations['findings'][number]) => ({
        id: f.id,
        severity: f.severity as 'critical' | 'warning' | 'info',
        category: f.category as 'gbp' | 'reviews' | 'seo' | 'ordering',
        code: f.code,
        title: f.title,
        recommendation: f.recommendation,
        estimatedImpactUsdMonthly: f.estimatedImpactUsdMonthly ?? undefined,
      })),
    };
  }
}

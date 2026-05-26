import {
  Body,
  Controller,
  Get,
  MessageEvent,
  Param,
  Post,
  Req,
  Sse,
} from '@nestjs/common';
import { Observable, Subject, finalize } from 'rxjs';
import type { Request } from 'express';
import { ScansService } from './scans.service';
import { CreateScanDto } from './dto/create-scan.dto';
import { RedisPubSubService } from '../../common/redis-pubsub.service';

@Controller('grader/scans')
export class ScansController {
  constructor(
    private readonly scansService: ScansService,
    private readonly pubsub: RedisPubSubService,
  ) {}

  @Post()
  async create(@Body() dto: CreateScanDto, @Req() req: Request) {
    const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0] ?? req.ip ?? null;
    const result = await this.scansService.create(dto.placeId, dto.email, ip ?? undefined);
    return result;
  }

  @Get('by-slug/:slug')
  async findBySlug(@Param('slug') slug: string) {
    const scan = await this.scansService.findBySlug(slug);
    if (!scan) {
      throw new (await import('@nestjs/common')).NotFoundException(`Scan with slug ${slug} not found`);
    }
    return scan;
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.scansService.findById(id);
  }

  @Sse(':id/stream')
  stream(@Param('id') id: string): Observable<MessageEvent> {
    const subject = new Subject<MessageEvent>();

    const cleanup = this.pubsub.subscribe(`scan:${id}`, (message) => {
      try {
        const event = JSON.parse(message) as { type: string };
        subject.next({ data: event });

        const terminalTypes = ['scan_completed', 'scan_failed'];
        if (terminalTypes.includes(event.type)) {
          setTimeout(() => subject.complete(), 100);
        }
      } catch {
        // Ignore malformed messages
      }
    });

    return subject.pipe(finalize(cleanup));
  }
}

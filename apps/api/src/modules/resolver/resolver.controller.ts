import { Body, Controller, Post } from '@nestjs/common';
import { ResolverService } from './resolver.service';
import { ResolveDto } from './dto/resolve.dto';

@Controller('grader')
export class ResolverController {
  constructor(private readonly resolverService: ResolverService) {}

  @Post('resolve')
  resolve(@Body() dto: ResolveDto) {
    return this.resolverService.resolve(dto.query, dto.city);
  }
}

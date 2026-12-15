import { Body, Controller, Get, Inject, Param, Patch, Post, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { PlatformAdminGuard } from '../../common/guards/auth.guard';
import type { ToggleFeatureFlagDto } from '../../dto/platform.dto';
import { PlatformService } from './platform.service';

@Controller('platform')
export class PlatformController {
  constructor(@Inject(PlatformService) private readonly platformService: PlatformService) {}

  @Get('health')
  health() {
    return this.platformService.getHealth();
  }

  @Get('health/live')
  liveness() {
    return this.platformService.getLiveness();
  }

  @Get('health/ready')
  readiness() {
    return this.platformService.getReadiness();
  }

  @Get('metrics')
  async prometheusMetrics(@Res() res: Response) {
    const text = await this.platformService.renderPrometheusMetrics();
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(text);
  }

  @Get('openapi')
  openApiSpec() {
    return this.platformService.getOpenApiSpec();
  }

  @UseGuards(PlatformAdminGuard)
  @Get('overview')
  getPlatformOverview() {
    return this.platformService.getPlatformOverview();
  }

  @UseGuards(PlatformAdminGuard)
  @Patch('feature-flags/:key')
  toggleFeatureFlag(@Param('key') key: string, @Body() body: ToggleFeatureFlagDto) {
    return this.platformService.toggleFeatureFlag(key, body);
  }

  @UseGuards(PlatformAdminGuard)
  @Post('jobs/process')
  processQueuedJobs() {
    return this.platformService.processQueuedJobs();
  }
}

import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { APP_IDENTITY } from '../../../../shared/constants';
import { METRICS_CONFIG } from '../../config/backend.config';
import { MetricsService } from '../../core/observability/metrics.service';
import type { ToggleFeatureFlagDto } from '../../dto/platform.dto';
import { buildOpenApiSpec } from './openapi.spec';
import { PlatformRepository } from './platform.repository';

@Injectable()
export class PlatformService {
  constructor(
    @Inject(PlatformRepository) private readonly platformRepo: PlatformRepository,
    @Inject(MetricsService) private readonly metrics: MetricsService,
  ) {}

  async getHealth() {
    const dbCheck = await this.platformRepo.checkHealth();
    return {
      status: dbCheck.ok ? 'ok' : 'degraded',
      service: METRICS_CONFIG.SERVICE_NAME,
      databaseDriver: dbCheck.driver,
      databaseLatencyMs: dbCheck.latencyMs,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  getLiveness() {
    return {
      status: 'alive',
      service: METRICS_CONFIG.SERVICE_NAME,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  async getReadiness() {
    const dbCheck = await this.platformRepo.checkHealth();
    if (!dbCheck.ok) {
      throw new ServiceUnavailableException('Database connection is not ready.');
    }
    return {
      status: 'ready',
      databaseDriver: dbCheck.driver,
      databaseLatencyMs: dbCheck.latencyMs,
      stateVersion: this.platformRepo.getStateVersion(),
      timestamp: new Date().toISOString(),
    };
  }

  async renderPrometheusMetrics(): Promise<string> {
    const counts = this.platformRepo.getMetricsCounts();
    const dbCheck = await this.platformRepo.checkHealth();
    return this.metrics.renderPrometheusText({
      driver: dbCheck.driver,
      dbHealthy: dbCheck.ok,
      ...counts,
    });
  }

  getOpenApiSpec() {
    return buildOpenApiSpec();
  }

  getPlatformOverview() {
    const snapshot = this.platformRepo.getOverviewSnapshot();
    const metricsSnap = this.metrics.getSnapshot();
    return {
      databaseDriver: this.platformRepo.getDriverName(),
      uptimeSeconds: Math.floor(process.uptime()),
      memoryMb: metricsSnap.memoryMb.rss,
      metrics: metricsSnap,
      ...snapshot,
    };
  }

  async toggleFeatureFlag(key: string, body: ToggleFeatureFlagDto) {
    const flag = await this.platformRepo.runTransaction((draft) => {
      const f = draft.featureFlags.find((x) => x.key === key);
      if (f) f.enabled = Boolean(body.enabled);
      return f;
    });
    return { flag };
  }

  async processQueuedJobs() {
    const processed = await this.platformRepo.runTransaction((draft) => {
      let count = 0;
      const now = new Date().toISOString();
      for (const job of draft.backgroundJobs) {
        if (job.status === 'queued') {
          job.status = 'completed';
          job.attempts += 1;
          job.completedAt = now;
          count++;
        }
      }
      return count;
    });
    return { processed };
  }
}

import { Injectable } from '@nestjs/common';
import { METRICS_CONFIG } from '../../config/backend.config';
import type { RequestMetricRecord } from '../../dto/platform.dto';
import { redactSensitive } from '../security/runtime-secret';

export type { RequestMetricRecord } from '../../dto/platform.dto';

@Injectable()
export class MetricsService {
  private readonly startedAt = Date.now();
  private totalRequests = 0;
  private total5xx = 0;
  private total4xx = 0;
  private rateLimitedCount = 0;
  private cacheHits = 0;
  private cacheMisses = 0;
  private readonly statusCounters = new Map<string, number>();
  private readonly bucketCounts = new Map<number, number>(METRICS_CONFIG.HISTOGRAM_BUCKETS_MS.map((b) => [b, 0]));
  private latencySumMs = 0;
  private readonly recentLatencies: number[] = [];

  recordHttpRequest(rec: RequestMetricRecord): void {
    this.totalRequests += 1;
    if (rec.statusCode >= 500) this.total5xx += 1;
    else if (rec.statusCode >= 400) this.total4xx += 1;
    if (rec.statusCode === 429) this.rateLimitedCount += 1;

    const statusClass = `${Math.floor(rec.statusCode / 100)}xx`;
    const key = `${rec.method}|${rec.routeGroup}|${statusClass}`;
    this.statusCounters.set(key, (this.statusCounters.get(key) ?? 0) + 1);

    const ms = Math.max(0, rec.durationMs);
    this.latencySumMs += ms;
    for (const bucket of METRICS_CONFIG.HISTOGRAM_BUCKETS_MS) {
      if (ms <= bucket) {
        this.bucketCounts.set(bucket, (this.bucketCounts.get(bucket) ?? 0) + 1);
      }
    }

    this.recentLatencies.push(ms);
    if (this.recentLatencies.length > METRICS_CONFIG.MAX_LATENCY_SAMPLES) {
      this.recentLatencies.shift();
    }
  }

  recordCacheHit(): void {
    this.cacheHits += 1;
  }

  recordCacheMiss(): void {
    this.cacheMisses += 1;
  }

  getLatencySummary(): { count: number; avgMs: number; p50Ms: number; p95Ms: number; p99Ms: number } {
    const n = this.recentLatencies.length;
    if (n === 0) {
      return { count: 0, avgMs: 0, p50Ms: 0, p95Ms: 0, p99Ms: 0 };
    }
    const sorted = [...this.recentLatencies].sort((a, b) => a - b);
    const pct = (q: number) => Number(sorted[Math.min(n - 1, Math.floor(n * q))].toFixed(2));
    const avg = Number((sorted.reduce((s, v) => s + v, 0) / n).toFixed(2));
    return {
      count: this.totalRequests,
      avgMs: avg,
      p50Ms: pct(0.5),
      p95Ms: pct(0.95),
      p99Ms: pct(0.99),
    };
  }

  getSnapshot() {
    const mem = process.memoryUsage();
    return {
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      totalRequests: this.totalRequests,
      total4xx: this.total4xx,
      total5xx: this.total5xx,
      rateLimitedCount: this.rateLimitedCount,
      cacheHits: this.cacheHits,
      cacheMisses: this.cacheMisses,
      latency: this.getLatencySummary(),
      memoryMb: {
        rss: Math.round(mem.rss / 1024 / 1024),
        heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
        heapTotal: Math.round(mem.heapTotal / 1024 / 1024),
      },
    };
  }

  logStructured(level: 'info' | 'warn' | 'error', event: string, meta: Record<string, unknown> = {}): void {
    const entry = {
      ts: new Date().toISOString(),
      level,
      service: METRICS_CONFIG.LOG_SERVICE_NAME,
      event,
      ...(redactSensitive(meta) as Record<string, unknown>),
    };
    const line = JSON.stringify(entry);
    if (level === 'error') console.error(line);
    else if (level === 'warn') console.warn(line);
    else console.log(line);
  }

  renderPrometheusText(extra: {
    driver: string;
    stores: number;
    products: number;
    orders: number;
    queuedJobs: number;
    deadLetterJobs: number;
    dbHealthy: boolean;
  }): string {
    const mem = process.memoryUsage();
    const lines: string[] = [
      '# HELP storevize_up Service availability gauge (1 = up)',
      '# TYPE storevize_up gauge',
      `storevize_up{driver="${extra.driver}"} 1`,
      '# HELP storevize_db_ready Database readiness gauge (1 = ready, 0 = unavailable)',
      '# TYPE storevize_db_ready gauge',
      `storevize_db_ready ${extra.dbHealthy ? 1 : 0}`,
      '# HELP storevize_process_uptime_seconds Process uptime in seconds',
      '# TYPE storevize_process_uptime_seconds gauge',
      `storevize_process_uptime_seconds ${Math.floor(process.uptime())}`,
      '# HELP storevize_process_resident_memory_bytes Resident set size in bytes',
      '# TYPE storevize_process_resident_memory_bytes gauge',
      `storevize_process_resident_memory_bytes ${mem.rss}`,
      '# HELP storevize_process_heap_used_bytes V8 heap used bytes',
      '# TYPE storevize_process_heap_used_bytes gauge',
      `storevize_process_heap_used_bytes ${mem.heapUsed}`,
      '# HELP storevize_http_requests_total Total HTTP API requests processed',
      '# TYPE storevize_http_requests_total counter',
      `storevize_http_requests_total ${this.totalRequests}`,
      '# HELP storevize_http_errors_5xx_total Total HTTP 5xx server errors',
      '# TYPE storevize_http_errors_5xx_total counter',
      `storevize_http_errors_5xx_total ${this.total5xx}`,
      '# HELP storevize_http_rate_limited_total Total HTTP 429 rate-limited requests',
      '# TYPE storevize_http_rate_limited_total counter',
      `storevize_http_rate_limited_total ${this.rateLimitedCount}`,
      '# HELP storevize_storefront_cache_hits_total Storefront response cache hits',
      '# TYPE storevize_storefront_cache_hits_total counter',
      `storevize_storefront_cache_hits_total ${this.cacheHits}`,
      '# HELP storevize_storefront_cache_misses_total Storefront response cache misses',
      '# TYPE storevize_storefront_cache_misses_total counter',
      `storevize_storefront_cache_misses_total ${this.cacheMisses}`,
      '# HELP storevize_http_request_duration_ms HTTP request latency histogram in milliseconds',
      '# TYPE storevize_http_request_duration_ms histogram',
    ];

    for (const bucket of METRICS_CONFIG.HISTOGRAM_BUCKETS_MS) {
      lines.push(`storevize_http_request_duration_ms_bucket{le="${bucket}"} ${this.bucketCounts.get(bucket) ?? 0}`);
    }
    lines.push(`storevize_http_request_duration_ms_bucket{le="+Inf"} ${this.totalRequests}`);
    lines.push(`storevize_http_request_duration_ms_sum ${this.latencySumMs.toFixed(2)}`);
    lines.push(`storevize_http_request_duration_ms_count ${this.totalRequests}`);

    for (const [key, count] of this.statusCounters.entries()) {
      const [method, route, statusClass] = key.split('|');
      lines.push(`storevize_http_requests_by_route_total{method="${method}",route="${route}",status="${statusClass}"} ${count}`);
    }

    lines.push('# HELP storevize_entities_count Current domain entity counts');
    lines.push('# TYPE storevize_entities_count gauge');
    lines.push(`storevize_entities_count{entity="stores"} ${extra.stores}`);
    lines.push(`storevize_entities_count{entity="products"} ${extra.products}`);
    lines.push(`storevize_entities_count{entity="orders"} ${extra.orders}`);
    lines.push(`storevize_entities_count{entity="queued_jobs"} ${extra.queuedJobs}`);
    lines.push(`storevize_entities_count{entity="dead_letter_jobs"} ${extra.deadLetterJobs}`);

    return `${lines.join('\n')}\n`;
  }
}

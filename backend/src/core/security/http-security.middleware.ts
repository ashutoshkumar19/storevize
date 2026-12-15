import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { APP_IDENTITY, HTTP_HEADERS } from '../../../../shared/constants';
import { SECURITY_CONFIG } from '../../config/backend.config';
import type { MetricsService } from '../observability/metrics.service';

interface RateBucket {
  count: number;
  resetAt: number;
}

export interface RequestWithContext extends Request {
  requestId?: string;
}

function classifyRoute(urlPath: string): { routeGroup: string; limit: number; windowMs: number } {
  const { WINDOW_MS, DEFAULTS } = SECURITY_CONFIG.RATE_LIMIT;
  const apiBase = APP_IDENTITY.API_BASE_PATH;
  if (/^\/api\/v1\/auth\/(login|register|password-reset)/.test(urlPath)) {
    return {
      routeGroup: 'auth_sensitive',
      limit: Number(process.env.RATE_LIMIT_AUTH_MAX || DEFAULTS.auth),
      windowMs: WINDOW_MS,
    };
  }
  if (/^\/api\/v1\/storefront\/[^/]+\/(checkout|payments\/verify|payments\/initiate)/.test(urlPath)) {
    return {
      routeGroup: 'storefront_checkout',
      limit: Number(process.env.RATE_LIMIT_CHECKOUT_MAX || DEFAULTS.checkout),
      windowMs: WINDOW_MS,
    };
  }
  if (urlPath.startsWith(`${apiBase}/webhooks/`)) {
    return {
      routeGroup: 'webhooks',
      limit: Number(process.env.RATE_LIMIT_WEBHOOK_MAX || DEFAULTS.webhooks),
      windowMs: WINDOW_MS,
    };
  }
  if (urlPath.startsWith(`${apiBase}/platform/`)) {
    return {
      routeGroup: 'platform',
      limit: Number(process.env.RATE_LIMIT_PLATFORM_MAX || DEFAULTS.platform),
      windowMs: WINDOW_MS,
    };
  }
  if (urlPath.startsWith(`${apiBase}/storefront/`)) {
    return {
      routeGroup: 'storefront_read',
      limit: Number(process.env.RATE_LIMIT_STOREFRONT_MAX || DEFAULTS.storefront),
      windowMs: WINDOW_MS,
    };
  }
  return {
    routeGroup: 'api_general',
    limit: Number(process.env.RATE_LIMIT_API_MAX || DEFAULTS.api),
    windowMs: WINDOW_MS,
  };
}

function resolveAllowedOrigins(): Set<string> {
  const allowed = new Set<string>();
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      allowed.add(new URL(appUrl).origin);
    } catch {
      // ignore invalid APP_URL
    }
  }
  const extra = process.env.CORS_ORIGINS?.split(',').map((s) => s.trim()).filter(Boolean) ?? [];
  for (const origin of extra) {
    allowed.add(origin);
  }
  return allowed;
}

export function createHttpSecurityMiddleware(metrics: MetricsService) {
  const buckets = new Map<string, RateBucket>();
  const allowedOrigins = resolveAllowedOrigins();
  const isProd = process.env.NODE_ENV === 'production';

  // Periodically prune expired rate-limit entries to prevent unbounded memory growth
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets.entries()) {
      if (bucket.resetAt <= now) {
        buckets.delete(key);
      }
    }
  }, SECURITY_CONFIG.RATE_LIMIT.CLEANUP_INTERVAL_MS);
  cleanupTimer.unref?.();

  return (req: RequestWithContext, res: Response, next: NextFunction): void => {
    const startNs = process.hrtime.bigint();
    const rawRequestId = req.headers[HTTP_HEADERS.REQUEST_ID];
    const incomingId = typeof rawRequestId === 'string' ? rawRequestId.trim() : '';
    const requestId = incomingId && /^[a-zA-Z0-9._-]{8,64}$/.test(incomingId) ? incomingId : crypto.randomUUID();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    // Production security headers (deliberately omitting X-Frame-Options for AI Studio iframe preview compatibility)
    res.setHeader('X-Content-Type-Options', SECURITY_CONFIG.HEADERS.X_CONTENT_TYPE_OPTIONS);
    res.setHeader('Referrer-Policy', SECURITY_CONFIG.HEADERS.REFERRER_POLICY);
    res.setHeader('Permissions-Policy', SECURITY_CONFIG.HEADERS.PERMISSIONS_POLICY);
    res.setHeader('X-DNS-Prefetch-Control', SECURITY_CONFIG.HEADERS.X_DNS_PREFETCH_CONTROL);
    res.setHeader('Cross-Origin-Opener-Policy', SECURITY_CONFIG.HEADERS.CROSS_ORIGIN_OPENER_POLICY);
    if (isProd || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', SECURITY_CONFIG.HEADERS.HSTS_VALUE);
    }

    const urlPath = req.originalUrl.split('?')[0];
    const isApi = urlPath.startsWith('/api/');

    if (isApi) {
      res.setHeader('Cache-Control', 'no-store');

      // Explicit allowlist CORS policy (no wildcard with credentials)
      const origin = req.headers.origin;
      if (origin) {
        const hostOrigin = `${req.protocol}://${req.get('host')}`;
        const isLocalDevOrigin =
          !isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
        if (origin === hostOrigin || allowedOrigins.has(origin) || isLocalDevOrigin) {
          res.setHeader('Access-Control-Allow-Origin', origin);
          res.setHeader('Vary', 'Origin');
          res.setHeader('Access-Control-Allow-Methods', SECURITY_CONFIG.CORS.ALLOWED_METHODS);
          res.setHeader('Access-Control-Allow-Headers', SECURITY_CONFIG.CORS.ALLOWED_HEADERS);
          res.setHeader('Access-Control-Max-Age', SECURITY_CONFIG.CORS.MAX_AGE_SECONDS);
        } else if (req.method === 'OPTIONS') {
          res.status(403).json({
            statusCode: 403,
            error: 'Forbidden',
            message: 'CORS origin not permitted.',
            requestId,
          });
          return;
        }
      }

      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }

      // Sliding-window rate limiting per IP + route class
      const routePolicy = classifyRoute(urlPath);
      const clientIp =
        (typeof req.headers['x-forwarded-for'] === 'string'
          ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
          : '') ||
        req.ip ||
        req.socket.remoteAddress ||
        'unknown';
      // Optional test bucket key header ONLY allowed outside production to test 429 deterministically
      const rawTestKey = req.headers[HTTP_HEADERS.RATE_LIMIT_TEST_KEY];
      const testScope =
        !isProd && typeof rawTestKey === 'string'
          ? `:${rawTestKey.slice(0, 32)}`
          : '';
      const bucketKey = `${routePolicy.routeGroup}:${clientIp}${testScope}`;
      const now = Date.now();
      let bucket = buckets.get(bucketKey);
      if (!bucket || bucket.resetAt <= now) {
        bucket = { count: 0, resetAt: now + routePolicy.windowMs };
        buckets.set(bucketKey, bucket);
      }
      bucket.count += 1;

      const remaining = Math.max(0, routePolicy.limit - bucket.count);
      res.setHeader('X-RateLimit-Limit', String(routePolicy.limit));
      res.setHeader('X-RateLimit-Remaining', String(remaining));
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)));

      if (bucket.count > routePolicy.limit) {
        const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
        res.setHeader(HTTP_HEADERS.RETRY_AFTER, String(retryAfterSec));
        metrics.recordHttpRequest({
          method: req.method,
          routeGroup: routePolicy.routeGroup,
          statusCode: 429,
          durationMs: Number(process.hrtime.bigint() - startNs) / 1e6,
        });
        res.status(429).json({
          statusCode: 429,
          error: 'Too Many Requests',
          message: `Rate limit exceeded. Retry after ${retryAfterSec}s.`,
          requestId,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      res.on('finish', () => {
        const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
        metrics.recordHttpRequest({
          method: req.method,
          routeGroup: routePolicy.routeGroup,
          statusCode: res.statusCode,
          durationMs,
        });
        if (res.statusCode >= 500 || process.env.LOG_HTTP === 'true') {
          metrics.logStructured(res.statusCode >= 500 ? 'error' : 'info', 'http.request', {
            requestId,
            method: req.method,
            path: urlPath,
            statusCode: res.statusCode,
            durationMs: Number(durationMs.toFixed(2)),
          });
        }
      });
    }

    next();
  };
}

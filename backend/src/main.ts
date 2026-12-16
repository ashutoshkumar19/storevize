import 'reflect-metadata';
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import swaggerUiDist from 'swagger-ui-dist';
import { APP_IDENTITY } from '../../shared/constants';
import { AppModule } from './app.module';
import { SERVER_CONFIG } from './config/backend.config';
import { MetricsService } from './core/observability/metrics.service';
import { GlobalHttpExceptionFilter } from './core/security/http-exception.filter';
import { createHttpSecurityMiddleware } from './core/security/http-security.middleware';
import { buildDevDocsHtml } from './modules/platform/dev-docs';

function buildSwaggerHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>StoreVize API — Swagger UI (OpenAPI 3.1)</title>
  <link rel="stylesheet" href="/api/docs/assets/swagger-ui.css" />
  <style>
    html { box-sizing: border-box; overflow-y: scroll; }
    *, *:before, *:after { box-sizing: inherit; }
    body { margin: 0; background: #f8fafc; font-family: system-ui, -apple-system, sans-serif; }
    .storevize-swagger-bar {
      background: #1f2a37; color: #f8fafc; padding: 12px 24px;
      display: flex; align-items: center; justify-content: space-between; gap: 16px;
      border-bottom: 1px solid #334155; font-size: 13px;
    }
    .storevize-swagger-bar a { color: #60a5fa; text-decoration: none; font-weight: 600; }
    .storevize-swagger-bar a:hover { text-decoration: underline; }
    .swagger-ui .topbar { display: none; }
  </style>
</head>
<body>
  <div class="storevize-swagger-bar">
    <div><strong>StoreVize Open-Source Commerce API</strong> &middot; OpenAPI 3.1 Interactive Swagger UI</div>
    <div style="display:flex;gap:16px;align-items:center;">
      <a href="${APP_IDENTITY.API_BASE_PATH}/platform/openapi" target="_blank" rel="noreferrer">OpenAPI JSON</a>
      <a href="/?docs=api-security-ops">Platform Docs</a>
      <a href="/">Back to StoreVize App</a>
    </div>
  </div>
  <div id="swagger-ui"></div>
    <script src="/api/docs/assets/swagger-ui-bundle.js"></script>
    <script src="/api/docs/assets/swagger-ui-standalone-preset.js"></script>
  <script>
    window.onload = function () {
      window.ui = SwaggerUIBundle({
        url: '${APP_IDENTITY.API_BASE_PATH}/platform/openapi',
        dom_id: '#swagger-ui',
        deepLinking: true,
        displayRequestDuration: true,
        filter: true,
        persistAuthorization: true,
        tryItOutEnabled: true,
        docExpansion: 'list',
        defaultModelsExpandDepth: 1,
        presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
        layout: 'StandaloneLayout'
      });
    };
  </script>
</body>
</html>`;
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['error', 'warn'],
  });

  const metrics = app.get(MetricsService);
  const expressApp = app.getHttpAdapter().getInstance();
  expressApp.disable('x-powered-by');
  expressApp.set('trust proxy', 1);

  // Enforce strict JSON & form payload limits to protect against memory exhaustion
  expressApp.use(express.json({ limit: SERVER_CONFIG.BODY_LIMIT }));
  expressApp.use(express.urlencoded({ extended: true, limit: SERVER_CONFIG.BODY_LIMIT }));

  // Correlation IDs, security headers, allowlist CORS, rate limiting, and Prometheus metrics
  expressApp.use(createHttpSecurityMiddleware(metrics));

  // Self-hosted Interactive Swagger UI (/api/docs and /api/v1/docs) using bundled swagger-ui-dist
  const swaggerDistPath = swaggerUiDist.getAbsoluteFSPath();
  expressApp.use('/api/docs/assets', express.static(swaggerDistPath, { maxAge: '1d' }));
  const swaggerHtml = buildSwaggerHtml();
  const serveSwagger = (_req: express.Request, res: express.Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.status(200).send(swaggerHtml);
  };
  expressApp.get('/api/docs', serveSwagger);
  expressApp.get('/api/docs/', serveSwagger);
  expressApp.get(`${APP_IDENTITY.API_BASE_PATH}/docs`, serveSwagger);
  expressApp.get(`${APP_IDENTITY.API_BASE_PATH}/docs/`, serveSwagger);

  // Professional Tangocard-inspired developer documentation (/api/developers/reference and /api/v1/developers/reference)
  const devDocsHtml = buildDevDocsHtml();
  const serveDevDocs = (_req: express.Request, res: express.Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.status(200).send(devDocsHtml);
  };
  expressApp.get('/api/developers/reference', serveDevDocs);
  expressApp.get('/api/developers/reference/', serveDevDocs);
  expressApp.get(`${APP_IDENTITY.API_BASE_PATH}/developers/reference`, serveDevDocs);
  expressApp.get(`${APP_IDENTITY.API_BASE_PATH}/developers/reference/`, serveDevDocs);
  expressApp.get('/api/developers', (_req: express.Request, res: express.Response) => res.redirect(302, '/api/developers/reference'));
  expressApp.get('/api/developers/', (_req: express.Request, res: express.Response) => res.redirect(302, '/api/developers/reference'));
  expressApp.get(`${APP_IDENTITY.API_BASE_PATH}/developers`, (_req: express.Request, res: express.Response) => res.redirect(302, `${APP_IDENTITY.API_BASE_PATH}/developers/reference`));
  expressApp.get(`${APP_IDENTITY.API_BASE_PATH}/developers/`, (_req: express.Request, res: express.Response) => res.redirect(302, `${APP_IDENTITY.API_BASE_PATH}/developers/reference`));

  // Consistent error envelope without stack trace or internal path leakage
  app.useGlobalFilters(new GlobalHttpExceptionFilter(metrics));
  app.setGlobalPrefix(APP_IDENTITY.API_PREFIX);

  // Root health endpoint: GET / returns 200 with {"message": "API is running"}
  expressApp.get('/', (_req: express.Request, res: express.Response) => {
    res.status(200).json({ message: 'API is running' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const serveFrontend = process.env.SERVE_FRONTEND !== 'false';
  const rootDir = process.cwd();
  const frontendViteConfig = path.resolve(rootDir, 'frontend/vite.config.ts');
  const frontendDistDir = path.resolve(rootDir, 'frontend', SERVER_CONFIG.DIST_DIR_NAME);
  const legacyDistDir = path.resolve(rootDir, SERVER_CONFIG.DIST_DIR_NAME);
  const distDir = fs.existsSync(frontendDistDir) ? frontendDistDir : legacyDistDir;

  if (!isProd && serveFrontend && fs.existsSync(frontendViteConfig)) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      configFile: frontendViteConfig,
      server: { middlewareMode: true },
      appType: 'spa',
    });

    // Mount Vite dev middleware ONLY for non-API routes so NestJS handles /api/v1/* cleanly
    expressApp.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (req.originalUrl.startsWith('/api/')) {
        return next();
      }
      return vite.middlewares(req, res, next);
    });
  } else if (isProd && serveFrontend && fs.existsSync(distDir)) {
    expressApp.use(
      express.static(distDir, {
        maxAge: SERVER_CONFIG.STATIC_MAX_AGE,
        immutable: true,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith(SERVER_CONFIG.INDEX_HTML_NAME)) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    expressApp.get(/^\/(?!api\/).*/, (_req: express.Request, res: express.Response) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, SERVER_CONFIG.INDEX_HTML_NAME));
    });
  }

  const port = Number(process.env.PORT || SERVER_CONFIG.DEFAULT_PORT);
  await app.listen(port, SERVER_CONFIG.BIND_HOST);

  const rawStorefrontPort = process.env.STOREFRONT_PORT ?? '3100';
  const storefrontPort = Number(rawStorefrontPort);
  let storefrontServer: http.Server | null = null;
  if (rawStorefrontPort !== '' && !Number.isNaN(storefrontPort) && storefrontPort > 0 && storefrontPort !== port) {
    storefrontServer = http.createServer(expressApp);
    await new Promise<void>((resolve) => {
      storefrontServer!.listen(storefrontPort, SERVER_CONFIG.BIND_HOST, () => resolve());
    }).catch(() => undefined);
  }

  metrics.logStructured('info', 'server.started', {
    port,
    storefrontPort: storefrontServer ? storefrontPort : undefined,
    env: process.env.NODE_ENV || 'development',
    serveFrontend,
  });

  // Graceful shutdown for zero-downtime rolling restarts (Docker / Kubernetes)
  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    metrics.logStructured('info', 'server.shutdown.start', { signal });
    const forceExit = setTimeout(() => process.exit(1), SERVER_CONFIG.SHUTDOWN_FORCE_EXIT_MS);
    forceExit.unref?.();
    try {
      if (storefrontServer) {
        await new Promise<void>((resolve) => storefrontServer!.close(() => resolve()));
      }
      await app.close();
      metrics.logStructured('info', 'server.shutdown.complete', { signal });
      process.exit(0);
    } catch (err) {
      metrics.logStructured('error', 'server.shutdown.error', {
        signal,
        message: err instanceof Error ? err.message : String(err),
      });
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  console.error('Failed to start StoreVize backend:', err);
  process.exit(1);
});

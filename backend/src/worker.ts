import 'dotenv/config';
import 'reflect-metadata';
import crypto from 'node:crypto';
import { isPrivateOrLocalHostname } from '../../shared/commerce-engine';
import type { BackgroundJob } from '../../shared/types';
import { WORKER_CONFIG } from './config/backend.config';
import { DatabaseService } from './core/database/database.service';
import { SmtpService } from './core/mail/smtp.service';
import { BaseRepository } from './core/repositories/base.repository';
import { getServerSigningSecret } from './core/security/runtime-secret';
import { VaultService } from './core/security/vault.service';

const WORKER_LOCK_ID = WORKER_CONFIG.ADVISORY_LOCK_ID;
const MAX_BATCH_CONCURRENCY = Math.max(
  1,
  Math.min(WORKER_CONFIG.MAX_CONCURRENCY, Number(process.env.WORKER_CONCURRENCY || WORKER_CONFIG.DEFAULT_CONCURRENCY)),
);
const MAX_JOB_ATTEMPTS = Math.max(
  1,
  Math.min(WORKER_CONFIG.MAX_ATTEMPTS_CAP, Number(process.env.WORKER_MAX_ATTEMPTS || WORKER_CONFIG.DEFAULT_MAX_ATTEMPTS)),
);
const POLL_INTERVAL_MS = Math.max(
  WORKER_CONFIG.MIN_POLL_MS,
  Number(process.env.WORKER_POLL_MS || WORKER_CONFIG.DEFAULT_POLL_MS),
);

function logWorker(level: 'info' | 'warn' | 'error', event: string, meta: Record<string, unknown> = {}) {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    service: WORKER_CONFIG.SERVICE_NAME,
    event,
    ...meta,
  });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

function computeBackoffMs(attempts: number): number {
  const base = WORKER_CONFIG.BACKOFF_BASE_MS * Math.pow(2, Math.min(attempts, WORKER_CONFIG.BACKOFF_MAX_EXP));
  const jitter = Math.floor(Math.random() * WORKER_CONFIG.BACKOFF_JITTER_MS);
  return base + jitter;
}

async function executeJob(job: BackgroundJob, smtp: SmtpService, vault: VaultService): Promise<void> {
  if (job.queue === 'emails' && job.payload && typeof job.payload.to === 'string') {
    const smtpSecrets =
      job.storeId && vault.isEnabled()
        ? await vault.resolveSecrets(job.tenantId, job.storeId, 'integrations', 'smtp')
        : {};
    await smtp.sendMail({
      to: job.payload.to,
      subject: typeof job.payload.subject === 'string' ? job.payload.subject : 'StoreVize Notification',
      text: typeof job.payload.text === 'string' ? job.payload.text : job.payloadSummary,
      config: {
        host: smtpSecrets.SMTP_HOST || undefined,
        port: smtpSecrets.SMTP_PORT ? Number(smtpSecrets.SMTP_PORT) : undefined,
        user: smtpSecrets.SMTP_USER || undefined,
        pass: smtpSecrets.SMTP_PASS || undefined,
        from: smtpSecrets.SMTP_FROM || undefined,
      },
    });
    return;
  }

  if (job.queue === 'webhooks' && job.payload && typeof job.payload.url === 'string') {
    const targetUrl = job.payload.url;
    const parsed = new URL(targetUrl);
    if (isPrivateOrLocalHostname(parsed.hostname)) {
      throw new Error(`Blocked SSRF webhook delivery to "${parsed.hostname}".`);
    }
    const bodyStr = JSON.stringify(job.payload.body ?? { event: job.payload.event ?? 'webhook.event', summary: job.payloadSummary });
    const secret =
      typeof job.payload.secret === 'string' && job.payload.secret
        ? job.payload.secret
        : getServerSigningSecret();
    const sig = crypto.createHmac('sha256', secret).update(bodyStr).digest('hex');

    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-StoreVize-Signature': sig,
      },
      body: bodyStr,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      throw new Error(`Webhook delivery failed with HTTP ${res.status}`);
    }
  }
}

async function runWorkerLoop() {
  const adapter = new DatabaseService();
  await adapter.ensureInitialized();
  const baseRepo = new BaseRepository(adapter);
  const smtp = new SmtpService();
  const vault = new VaultService();

  logWorker('info', 'worker.started', {
    driver: baseRepo.getDriverName(),
    concurrency: MAX_BATCH_CONCURRENCY,
    maxAttempts: MAX_JOB_ATTEMPTS,
    pollMs: POLL_INTERVAL_MS,
  });

  let shuttingDown = false;
  let running = false;
  const nextEligibleAt = new Map<string, number>();

  const processBatch = async () => {
    if (shuttingDown || running) return;
    running = true;
    let locked = false;
    try {
      // Multi-instance safety: acquire advisory lock so two worker replicas never double-process a batch
      locked = await baseRepo.tryAcquireWorkerLock(WORKER_LOCK_ID);
      if (!locked) {
        return;
      }

      // Sync latest persisted state from PostgreSQL before reading queued jobs
      await baseRepo.refreshState();

      const nowMs = Date.now();
      const UNPAID_EXPIRY_MS = 30 * 60 * 1000;
      const hasExpiredUnpaidOrders = baseRepo.findAll('orders', (o) =>
        o.channel === 'storefront' &&
        o.status === 'pending' &&
        o.paymentStatus === 'unpaid' &&
        o.paymentProvider !== 'cod' &&
        o.paymentProvider !== 'bank_transfer' &&
        nowMs - Date.parse(o.createdAt) > UNPAID_EXPIRY_MS,
      ).length > 0;

      if (hasExpiredUnpaidOrders) {
        await baseRepo.runInTransaction((draft) => {
          const nowIso = new Date().toISOString();
          for (const order of draft.orders) {
            if (
              order.channel === 'storefront' &&
              order.status === 'pending' &&
              order.paymentStatus === 'unpaid' &&
              order.paymentProvider !== 'cod' &&
              order.paymentProvider !== 'bank_transfer' &&
              nowMs - Date.parse(order.createdAt) > UNPAID_EXPIRY_MS
            ) {
              order.status = 'cancelled';
              order.updatedAt = nowIso;
              order.history.unshift({
                at: nowIso,
                actor: 'worker',
                event: 'Order auto-cancelled after 30m unpaid timeout; reserved stock released.',
              });
              for (const item of order.items) {
                const product = draft.products.find((p) => p.id === item.productId && p.storeId === order.storeId);
                if (product && product.type === 'physical') {
                  product.stock += item.quantity;
                  if (item.variantId) {
                    const v = product.variants.find((vx) => vx.id === item.variantId);
                    if (v) v.stock += item.quantity;
                  }
                }
              }
            }
          }
        });
      }

      const candidates = baseRepo
        .findAll('backgroundJobs', (j) => {
          if (j.status !== 'queued') return false;
          const retryAfter = nextEligibleAt.get(j.id) ?? 0;
          return retryAfter <= nowMs;
        })
        .slice(0, MAX_BATCH_CONCURRENCY);

      if (candidates.length === 0) return;

      const results = new Map<string, { ok: boolean; error?: string }>();
      await Promise.all(
        candidates.map(async (job) => {
          try {
            await executeJob(job, smtp, vault);
            results.set(job.id, { ok: true });
          } catch (err) {
            results.set(job.id, { ok: false, error: err instanceof Error ? err.message : String(err) });
          }
        }),
      );

      const outcome = await baseRepo.runInTransaction((draft) => {
        let completed = 0;
        let retried = 0;
        let deadLettered = 0;
        const now = new Date().toISOString();

        for (const job of draft.backgroundJobs) {
          const res = results.get(job.id);
          if (!res || job.status !== 'queued') continue;
          job.attempts += 1;
          if (res.ok) {
            job.status = 'completed';
            job.completedAt = now;
            completed += 1;
          } else {
            job.lastError = res.error;
            if (job.attempts >= MAX_JOB_ATTEMPTS) {
              job.status = 'failed';
              job.completedAt = now;
              deadLettered += 1;
            } else {
              nextEligibleAt.set(job.id, Date.now() + computeBackoffMs(job.attempts));
              retried += 1;
            }
          }
        }
        return { completed, retried, deadLettered };
      });

      if (outcome.completed > 0 || outcome.retried > 0 || outcome.deadLettered > 0) {
        logWorker('info', 'worker.batch_processed', outcome);
      }
    } catch (err) {
      logWorker('error', 'worker.batch_error', {
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      if (locked) {
        await baseRepo.releaseWorkerLock(WORKER_LOCK_ID);
      }
      running = false;
    }
  };

  await processBatch();
  const timer = setInterval(() => {
    void processBatch();
  }, POLL_INTERVAL_MS);

  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(timer);
    logWorker('info', 'worker.shutdown.start', { signal });
    const deadline = Date.now() + WORKER_CONFIG.SHUTDOWN_DRAIN_MS;
    while (running && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 100));
    }
    await adapter.onModuleDestroy();
    logWorker('info', 'worker.shutdown.complete', { signal });
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

runWorkerLoop().catch((err) => {
  logWorker('error', 'worker.fatal', {
    message: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});

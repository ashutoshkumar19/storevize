import { Inject, Injectable, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import fs from 'node:fs';
import path from 'node:path';
import { Pool, type PoolConfig } from 'pg';
import type { DatabaseState } from '../../../../shared/types';
import { DATABASE_CONFIG } from '../../config/backend.config';
import { RedisService } from '../cache/redis.service';
import type { DatabaseDriverName, DatabaseHealthStatus, IDatabaseAdapter } from './database-adapter.interface';
import {
  loadStateFromRelationalTables,
  syncStateDiffToRelationalTables,
  syncStateToRelationalTables,
} from './postgres-relational-sync';
import { createCleanProductionState } from './seed-data';

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'backend/database/migrations');
const MIGRATION_LOCK_ID = 94827100;

@Injectable()
export class DatabaseService implements IDatabaseAdapter, OnModuleInit, OnModuleDestroy {
  private pool: Pool | null = null;
  private state: DatabaseState = createCleanProductionState();
  private readonly driver: DatabaseDriverName = 'postgres';
  private initialized = false;
  private mutationQueue: Promise<unknown> = Promise.resolve();
  private stateVersion = 1;
  private readonly mutateListeners = new Set<() => void>();

  constructor(@Optional() @Inject(RedisService) private readonly redis?: RedisService) {}

  async onModuleInit(): Promise<void> {
    await this.ensureInitialized();
  }

  async onModuleDestroy(): Promise<void> {
    await this.mutationQueue.catch(() => undefined);
    if (this.pool) {
      await this.pool.end().catch(() => undefined);
      this.pool = null;
    }
  }

  onMutate(listener: () => void): () => void {
    this.mutateListeners.add(listener);
    return () => this.mutateListeners.delete(listener);
  }

  getDriverName(): DatabaseDriverName {
    return this.driver;
  }

  getStateVersion(): number {
    return this.stateVersion;
  }

  getPool(): Pool {
    if (!this.pool) {
      throw new Error('[StoreVize DB] PostgreSQL pool is not initialized.');
    }
    return this.pool;
  }

  async checkHealth(): Promise<DatabaseHealthStatus> {
    const t0 = performance.now();
    await this.ensureInitialized();
    if (!this.pool) {
      return { ok: false, driver: 'postgres', latencyMs: Number((performance.now() - t0).toFixed(2)) };
    }
    try {
      await this.pool.query('SELECT 1');
      return { ok: true, driver: 'postgres', latencyMs: Number((performance.now() - t0).toFixed(2)) };
    } catch {
      return { ok: false, driver: 'postgres', latencyMs: Number((performance.now() - t0).toFixed(2)) };
    }
  }

  private buildPoolConfig(): PoolConfig {
    const databaseUrl = process.env.DATABASE_URL?.trim();
    const pgHost = process.env.PGHOST?.trim();

    if (!databaseUrl && !pgHost) {
      throw new Error(
        '[StoreVize DB] PostgreSQL is required to run StoreVize. Set DATABASE_URL or PGHOST/PGUSER/PGPASSWORD/PGDATABASE (local disk persistence is disabled).',
      );
    }

    const wantsSsl =
      process.env.PGSSL === 'true' ||
      process.env.PGSSLMODE === 'require' ||
      Boolean(databaseUrl && /sslmode=(require|verify-ca|verify-full)/i.test(databaseUrl));

    const ssl = wantsSsl
      ? { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== 'false' }
      : undefined;

    const base: PoolConfig = {
      max: Number(process.env.PG_POOL_MAX || DATABASE_CONFIG.DEFAULT_PG_POOL_MAX),
      idleTimeoutMillis: DATABASE_CONFIG.PG_IDLE_TIMEOUT_MS,
      connectionTimeoutMillis: DATABASE_CONFIG.PG_CONNECT_TIMEOUT_MS,
      ssl,
    };

    if (databaseUrl) {
      return { ...base, connectionString: databaseUrl };
    }

    return {
      ...base,
      host: pgHost,
      port: Number(process.env.PGPORT || DATABASE_CONFIG.DEFAULT_PG_PORT),
      user: process.env.PGUSER || DATABASE_CONFIG.DEFAULT_PG_USER,
      password: process.env.PGPASSWORD || '',
      database: process.env.PGDATABASE || DATABASE_CONFIG.DEFAULT_PG_DATABASE,
    };
  }

  private async runMigrations(pool: Pool): Promise<void> {
    if (!fs.existsSync(MIGRATIONS_DIR)) return;
    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    if (files.length === 0) return;

    const client = await pool.connect();
    try {
      await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_ID]);
      await client.query(
        `CREATE TABLE IF NOT EXISTS schema_migrations (
          version TEXT PRIMARY KEY,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`,
      );

      const appliedRes = await client.query<{ version: string }>('SELECT version FROM schema_migrations');
      const applied = new Set(appliedRes.rows.map((r) => r.version));

      for (const file of files) {
        if (applied.has(file)) continue;
        const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf-8');
        await client.query('BEGIN');
        try {
          await client.query(sql);
          await client.query('INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT DO NOTHING', [file]);
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK').catch(() => undefined);
          throw err;
        }
      }
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_ID]).catch(() => undefined);
      client.release();
    }
  }

  async ensureInitialized(): Promise<void> {
    if (this.initialized) return;

    const config = this.buildPoolConfig();
    const pool = new Pool(config);

    try {
      await pool.query('SELECT 1');
      await this.runMigrations(pool);
      this.pool = pool;

      const loaded = await loadStateFromRelationalTables(pool);
      if (loaded) {
        this.state = loaded;
      } else {
        this.state = createCleanProductionState();
        await this.persistInitialSeed(this.state);
      }

      this.initialized = true;
    } catch (err) {
      await pool.end().catch(() => undefined);
      this.pool = null;
      throw new Error(
        `[StoreVize DB] Failed to initialize required PostgreSQL database: ${(err as Error).message}`,
      );
    }
  }

  getState(): DatabaseState {
    return this.state;
  }

  /**
   * Reloads state from normalized PostgreSQL tables (used by background workers or multi-instance sync).
   */
  async refreshState(): Promise<void> {
    await this.ensureInitialized();
    const loaded = await loadStateFromRelationalTables(this.getPool());
    if (loaded) {
      this.state = loaded;
      this.stateVersion += 1;
    }
  }

  /**
   * Serializes state mutations through a strict async mutex with transactional diff-sync
   * directly into normalized PostgreSQL tables.
   */
  async mutate<T>(fn: (draft: DatabaseState) => T): Promise<T> {
    await this.ensureInitialized();

    let result!: T;
    const run = async (): Promise<void> => {
      const pool = this.getPool();
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK_ID + 1]);
        const draft = structuredClone(this.state);
        result = fn(draft);
        await syncStateDiffToRelationalTables(client, this.state, draft);
        this.capInMemoryOperationalLogs(draft);
        await client.query('COMMIT');
        this.state = draft;
        this.stateVersion += 1;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }

      for (const listener of this.mutateListeners) {
        try {
          listener();
        } catch {
          // isolate cache invalidation listener errors
        }
      }
    };

    const next = this.mutationQueue.then(run, run);
    this.mutationQueue = next.catch(() => undefined);
    await next;
    return result;
  }

  /**
   * Guarantees at-most-once execution using Redis L1 + PostgreSQL `idempotency_keys` L2.
   */
  async executeIdempotent<T>(
    scope: string,
    key: string | undefined,
    fn: () => Promise<T>,
    context?: { tenantId?: string; storeId?: string },
  ): Promise<{ value: T; replayed: boolean }> {
    const cleanKey = key?.trim().slice(0, DATABASE_CONFIG.MAX_IDEMPOTENCY_KEY_LENGTH);
    if (!cleanKey) {
      return { value: await fn(), replayed: false };
    }

    await this.ensureInitialized();
    const composite = `${scope}:${cleanKey}`;
    if (this.redis?.isConfigured()) {
      const raw = await this.redis.get(`idemp:${composite}`);
      if (raw) {
        try {
          return { value: JSON.parse(raw) as T, replayed: true };
        } catch {
          // fall through to Postgres
        }
      }
    }

    const pool = this.getPool();
    const defaultStore = this.state.stores[0];
    const tenantId = context?.tenantId || defaultStore?.tenantId;
    const storeId = context?.storeId || defaultStore?.id;

    if (tenantId && storeId) {
      const existing = await this.queryWithTenantRls<{ response_body: T }>(
        tenantId,
        `SELECT response_body FROM idempotency_keys
         WHERE store_id = $1 AND scope = $2 AND idempotency_key = $3 AND expires_at > NOW()
         LIMIT 1`,
        [storeId, scope, cleanKey],
      );
      if (existing.length > 0) {
        return { value: existing[0].response_body, replayed: true };
      }
    }

    const value = await fn();

    if (this.redis?.isConfigured()) {
      await this.redis.set(`idemp:${composite}`, JSON.stringify(value), DATABASE_CONFIG.IDEMPOTENCY_TTL_MS);
    }

    if (tenantId && storeId) {
      await this.queryWithTenantRls(
        tenantId,
        `INSERT INTO idempotency_keys (tenant_id, store_id, scope, idempotency_key, response_status, response_body)
         VALUES ($1, $2, $3, $4, 200, $5::jsonb)
         ON CONFLICT (store_id, scope, idempotency_key) DO UPDATE
           SET response_body = EXCLUDED.response_body, expires_at = NOW() + INTERVAL '24 hours'`,
        [tenantId, storeId, scope, cleanKey, JSON.stringify(value)],
      ).catch(() => undefined);
    }

    // Periodically prune expired keys
    void pool.query('DELETE FROM idempotency_keys WHERE expires_at <= NOW()').catch(() => undefined);

    return { value, replayed: false };
  }

  async tryAcquireWorkerLock(lockId: number): Promise<boolean> {
    if (!this.pool) return false;
    const res = await this.pool.query<{ locked: boolean }>('SELECT pg_try_advisory_lock($1) AS locked', [lockId]);
    return Boolean(res.rows[0]?.locked);
  }

  async releaseWorkerLock(lockId: number): Promise<void> {
    if (!this.pool) return;
    await this.pool.query('SELECT pg_advisory_unlock($1)', [lockId]).catch(() => undefined);
  }

  async queryWithTenantRls<T extends Record<string, unknown>>(
    tenantId: string,
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    const pool = this.getPool();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [tenantId]);
      const res = await client.query<T>(sql, params);
      await client.query('COMMIT');
      return res.rows;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async recordDeadLetterJob(params: {
    id: string;
    tenantId: string;
    queue: string;
    payload: unknown;
    attempts: number;
    lastError: string;
  }): Promise<void> {
    await this.queryWithTenantRls(
      params.tenantId,
      `INSERT INTO dead_letter_jobs (id, tenant_id, queue, payload, attempts, last_error, failed_at)
       VALUES ($1, $2, $3, $4::jsonb, $5, $6, NOW())
       ON CONFLICT (id) DO UPDATE SET attempts = EXCLUDED.attempts, last_error = EXCLUDED.last_error, failed_at = NOW()`,
      [params.id, params.tenantId, params.queue, JSON.stringify(params.payload ?? {}), params.attempts, params.lastError],
    );
  }

  private capInMemoryOperationalLogs(draft: DatabaseState): void {
    const caps = DATABASE_CONFIG.LOG_CAPS;
    if (draft.auditLogs.length > caps.auditLogs) draft.auditLogs.length = caps.auditLogs;
    if (draft.automationLogs.length > caps.automationLogs) draft.automationLogs.length = caps.automationLogs;
    if (draft.stockMovements.length > caps.stockMovements) draft.stockMovements.length = caps.stockMovements;
    if (draft.backgroundJobs.length > caps.backgroundJobs) draft.backgroundJobs.length = caps.backgroundJobs;
    if (draft.connectorSyncLogs && draft.connectorSyncLogs.length > caps.connectorSyncLogs) {
      draft.connectorSyncLogs.length = caps.connectorSyncLogs;
    }
  }

  private async persistInitialSeed(snapshot: DatabaseState): Promise<void> {
    const client = await this.getPool().connect();
    try {
      await client.query('BEGIN');
      await syncStateToRelationalTables(client, snapshot);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
}

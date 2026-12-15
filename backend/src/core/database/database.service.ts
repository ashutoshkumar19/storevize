import { Inject, Injectable, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import type { DatabaseState } from '../../../../shared/types';
import { DATABASE_CONFIG } from '../../config/backend.config';
import { RedisService } from '../cache/redis.service';
import type { DatabaseDriverName, DatabaseHealthStatus, IDatabaseAdapter } from './database-adapter.interface';
import { syncStateToRelationalTables } from './postgres-relational-sync';
import { createCleanProductionState } from './seed-data';

const DATA_DIR = path.resolve(process.cwd(), DATABASE_CONFIG.DATA_DIR_NAME);
const DATA_FILE = path.join(DATA_DIR, DATABASE_CONFIG.DATA_FILE_NAME);

interface IdempotencyEntry {
  result: unknown;
  expiresAt: number;
}

@Injectable()
export class DatabaseService implements IDatabaseAdapter, OnModuleInit, OnModuleDestroy {
  private pool: Pool | null = null;
  private state: DatabaseState = createCleanProductionState();
  private driver: DatabaseDriverName = 'local-disk';
  private initialized = false;
  private mutationQueue: Promise<unknown> = Promise.resolve();
  private stateVersion = 1;
  private readonly mutateListeners = new Set<() => void>();
  private readonly idempotencyStore = new Map<string, IdempotencyEntry>();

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

  async checkHealth(): Promise<DatabaseHealthStatus> {
    const t0 = performance.now();
    await this.ensureInitialized();
    if (this.driver === 'postgres' && this.pool) {
      try {
        await this.pool.query('SELECT 1');
        return { ok: true, driver: 'postgres', latencyMs: Number((performance.now() - t0).toFixed(2)) };
      } catch {
        return { ok: false, driver: 'postgres', latencyMs: Number((performance.now() - t0).toFixed(2)) };
      }
    }
    const readable = fs.existsSync(DATA_DIR);
    return { ok: readable, driver: 'local-disk', latencyMs: Number((performance.now() - t0).toFixed(2)) };
  }

  async ensureInitialized(): Promise<void> {
    if (this.initialized) return;

    const hasPgEnv = Boolean(process.env.DATABASE_URL || process.env.PGHOST);
    if (hasPgEnv) {
      try {
        this.pool = process.env.DATABASE_URL
          ? new Pool({
              connectionString: process.env.DATABASE_URL,
              max: Number(process.env.PG_POOL_MAX || DATABASE_CONFIG.DEFAULT_PG_POOL_MAX),
              idleTimeoutMillis: DATABASE_CONFIG.PG_IDLE_TIMEOUT_MS,
              connectionTimeoutMillis: DATABASE_CONFIG.PG_CONNECT_TIMEOUT_MS,
            })
          : new Pool({
              host: process.env.PGHOST,
              port: Number(process.env.PGPORT || DATABASE_CONFIG.DEFAULT_PG_PORT),
              user: process.env.PGUSER || DATABASE_CONFIG.DEFAULT_PG_USER,
              password: process.env.PGPASSWORD || '',
              database: process.env.PGDATABASE || DATABASE_CONFIG.DEFAULT_PG_DATABASE,
              max: Number(process.env.PG_POOL_MAX || DATABASE_CONFIG.DEFAULT_PG_POOL_MAX),
              idleTimeoutMillis: DATABASE_CONFIG.PG_IDLE_TIMEOUT_MS,
              connectionTimeoutMillis: DATABASE_CONFIG.PG_CONNECT_TIMEOUT_MS,
            });

        await this.pool.query(
          `CREATE TABLE IF NOT EXISTS platform_state_blobs (
            key TEXT PRIMARY KEY,
            payload JSONB NOT NULL,
            version BIGINT NOT NULL DEFAULT 1,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )`,
        );
        await this.pool.query(
          `ALTER TABLE platform_state_blobs ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1`,
        );

        const existing = await this.pool.query<{ payload: DatabaseState; version: string | number }>(
          'SELECT payload, version FROM platform_state_blobs WHERE key = $1',
          [DATABASE_CONFIG.STATE_BLOB_KEY],
        );

        this.driver = 'postgres';

        if (existing.rows.length > 0 && existing.rows[0].payload) {
          this.state = existing.rows[0].payload;
          this.stateVersion = Number(existing.rows[0].version || 1);
          const tenantCheck = await this.pool
            .query<{ count: string }>('SELECT COUNT(*)::text AS count FROM tenants')
            .catch(() => ({ rows: [{ count: '1' }] }));
          if (Number(tenantCheck.rows[0]?.count ?? 0) === 0 && this.state.tenants.length > 0) {
            await this.persistState(this.state);
          }
        } else {
          this.state = createCleanProductionState();
          await this.persistState(this.state);
          this.stateVersion = 1;
        }

        this.initialized = true;
        return;
      } catch (err) {
        console.warn('[StoreVize DB] PostgreSQL unavailable, falling back to local disk persistence:', (err as Error).message);
        if (this.pool) {
          await this.pool.end().catch(() => undefined);
          this.pool = null;
        }
      }
    }

    // Local persistent disk driver (atomic JSON file storage)
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as DatabaseState;
        if (parsed && Array.isArray(parsed.stores) && Array.isArray(parsed.products)) {
          this.state = parsed;
        } else {
          this.state = createCleanProductionState();
          this.persistToDiskSync(this.state);
        }
      } else {
        this.state = createCleanProductionState();
        this.persistToDiskSync(this.state);
      }
    } catch {
      this.state = createCleanProductionState();
    }

    this.driver = 'local-disk';
    this.initialized = true;
  }

  getState(): DatabaseState {
    return this.state;
  }

  /**
   * Reloads state from PostgreSQL (or disk) if a newer version was committed by
   * another process (e.g., background worker vs API server).
   */
  async refreshState(): Promise<void> {
    await this.ensureInitialized();
    if (this.driver === 'postgres' && this.pool) {
      const res = await this.pool.query<{ payload: DatabaseState; version: string | number }>(
        'SELECT payload, version FROM platform_state_blobs WHERE key = $1',
        [DATABASE_CONFIG.STATE_BLOB_KEY],
      );
      const row = res.rows[0];
      if (row && row.payload) {
        const remoteVersion = Number(row.version || 1);
        if (remoteVersion !== this.stateVersion) {
          this.state = row.payload;
          this.stateVersion = remoteVersion;
        }
      }
    } else if (this.driver === 'local-disk' && fs.existsSync(DATA_FILE)) {
      try {
        const raw = fs.readFileSync(DATA_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as DatabaseState;
        if (parsed && Array.isArray(parsed.stores) && Array.isArray(parsed.products)) {
          this.state = parsed;
        }
      } catch {
        // ignore transient read error
      }
    }
  }

  /**
   * Serializes state mutations through a strict async mutex with transactional clone/rollback.
   * When backed by PostgreSQL, acquires a FOR UPDATE row lock and refreshes stale state before
   * applying fn(draft), preventing lost updates across API and worker containers.
   */
  async mutate<T>(fn: (draft: DatabaseState) => T): Promise<T> {
    await this.ensureInitialized();

    let result!: T;
    const run = async (): Promise<void> => {
      if (this.driver === 'postgres' && this.pool) {
        const client = await this.pool.connect();
        try {
          await client.query('BEGIN');
          const lockedRow = await client.query<{ payload: DatabaseState; version: string | number }>(
            'SELECT payload, version FROM platform_state_blobs WHERE key = $1 FOR UPDATE',
            [DATABASE_CONFIG.STATE_BLOB_KEY],
          );
          const baseState =
            lockedRow.rows[0]?.payload && Number(lockedRow.rows[0].version || 1) !== this.stateVersion
              ? lockedRow.rows[0].payload
              : this.state;

          const draft = structuredClone(baseState);
          result = fn(draft);
          this.capOperationalLogs(draft);

          const upserted = await client.query<{ version: string | number }>(
            `INSERT INTO platform_state_blobs (key, payload, version, updated_at)
             VALUES ($1, $2::jsonb, 1, NOW())
             ON CONFLICT (key) DO UPDATE
               SET payload = EXCLUDED.payload,
                   version = platform_state_blobs.version + 1,
                   updated_at = NOW()
             RETURNING version`,
            [DATABASE_CONFIG.STATE_BLOB_KEY, JSON.stringify(draft)],
          );
          await syncStateToRelationalTables(client, draft);
          await client.query('COMMIT');
          this.state = draft;
          this.stateVersion = Number(upserted.rows[0]?.version || this.stateVersion + 1);
        } catch (err) {
          await client.query('ROLLBACK').catch(() => undefined);
          throw err;
        } finally {
          client.release();
        }
      } else {
        const draft = structuredClone(this.state);
        result = fn(draft);
        this.capOperationalLogs(draft);
        this.persistToDiskSync(draft);
        this.state = draft;
        this.stateVersion += 1;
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
   * Executes a critical write operation at most once per (scope, idempotencyKey).
   * Prevents duplicate orders, double inventory deductions, and double refunds on retries.
   */
  async executeIdempotent<T>(scope: string, key: string | undefined, fn: () => Promise<T>): Promise<{ value: T; replayed: boolean }> {
    const cleanKey = key?.trim().slice(0, DATABASE_CONFIG.MAX_IDEMPOTENCY_KEY_LENGTH);
    if (!cleanKey) {
      return { value: await fn(), replayed: false };
    }

    const now = Date.now();
    const composite = `${scope}:${cleanKey}`;
    if (this.redis?.isConfigured()) {
      const raw = await this.redis.get(`idemp:${composite}`);
      if (raw) {
        try {
          return { value: JSON.parse(raw) as T, replayed: true };
        } catch {
          // fall through
        }
      }
    }
    const existing = this.idempotencyStore.get(composite);
    if (existing && existing.expiresAt > now) {
      return { value: existing.result as T, replayed: true };
    }

    const value = await fn();
    if (this.redis?.isConfigured()) {
      await this.redis.set(`idemp:${composite}`, JSON.stringify(value), DATABASE_CONFIG.IDEMPOTENCY_TTL_MS);
    }
    if (this.idempotencyStore.size >= DATABASE_CONFIG.MAX_IDEMPOTENCY_KEYS) {
      for (const [k, v] of this.idempotencyStore.entries()) {
        if (v.expiresAt <= now) this.idempotencyStore.delete(k);
      }
      if (this.idempotencyStore.size >= DATABASE_CONFIG.MAX_IDEMPOTENCY_KEYS) {
        const oldest = this.idempotencyStore.keys().next().value;
        if (oldest) this.idempotencyStore.delete(oldest);
      }
    }
    this.idempotencyStore.set(composite, { result: value, expiresAt: now + DATABASE_CONFIG.IDEMPOTENCY_TTL_MS });
    return { value, replayed: false };
  }

  /**
   * Acquires a PostgreSQL transaction-independent advisory lock for multi-instance workers.
   * Returns true in local-disk single-instance mode.
   */
  async tryAcquireWorkerLock(lockId: number): Promise<boolean> {
    if (this.driver !== 'postgres' || !this.pool) return true;
    const res = await this.pool.query<{ locked: boolean }>('SELECT pg_try_advisory_lock($1) AS locked', [lockId]);
    return Boolean(res.rows[0]?.locked);
  }

  async releaseWorkerLock(lockId: number): Promise<void> {
    if (this.driver !== 'postgres' || !this.pool) return;
    await this.pool.query('SELECT pg_advisory_unlock($1)', [lockId]).catch(() => undefined);
  }

  /**
   * Executes a tenant-scoped PostgreSQL query with Row-Level Security context when Postgres is active.
   */
  async queryWithTenantRls<T extends Record<string, unknown>>(
    tenantId: string,
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    if (!this.pool) return [];
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [tenantId]);
      const res = await client.query<T>(sql, params);
      await client.query('COMMIT');
      return res.rows;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private capOperationalLogs(draft: DatabaseState): void {
    const caps = DATABASE_CONFIG.LOG_CAPS;
    if (draft.auditLogs.length > caps.auditLogs) draft.auditLogs.length = caps.auditLogs;
    if (draft.automationLogs.length > caps.automationLogs) draft.automationLogs.length = caps.automationLogs;
    if (draft.stockMovements.length > caps.stockMovements) draft.stockMovements.length = caps.stockMovements;
    if (draft.backgroundJobs.length > caps.backgroundJobs) draft.backgroundJobs.length = caps.backgroundJobs;
    if (draft.connectorSyncLogs && draft.connectorSyncLogs.length > caps.connectorSyncLogs) {
      draft.connectorSyncLogs.length = caps.connectorSyncLogs;
    }
  }

  private persistToDiskSync(snapshot: DatabaseState): void {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DATA_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(snapshot, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DATA_FILE);
  }

  private async persistState(snapshot: DatabaseState): Promise<void> {
    if (this.driver === 'postgres' && this.pool) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO platform_state_blobs (key, payload, version, updated_at)
           VALUES ($1, $2::jsonb, 1, NOW())
           ON CONFLICT (key) DO UPDATE
             SET payload = EXCLUDED.payload,
                 version = platform_state_blobs.version + 1,
                 updated_at = NOW()`,
          [DATABASE_CONFIG.STATE_BLOB_KEY, JSON.stringify(snapshot)],
        );
        await syncStateToRelationalTables(client, snapshot);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    } else {
      this.persistToDiskSync(snapshot);
    }
  }
}

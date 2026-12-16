import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseState } from '../../../../shared/types';
import {
  DATABASE_ADAPTER_TOKEN,
  type DatabaseDriverName,
  type DatabaseHealthStatus,
  type IDatabaseAdapter,
  type IdempotentExecutionResult,
} from '../database/database-adapter.interface';

/**
 * Keys of DatabaseState that represent typed entity collections (arrays).
 */
export type CollectionKey = {
  [K in keyof DatabaseState]-?: NonNullable<DatabaseState[K]> extends Array<unknown> ? K : never;
}[keyof DatabaseState];

/**
 * Element type of a given DatabaseState collection key.
 */
export type CollectionRecord<K extends CollectionKey> =
  NonNullable<DatabaseState[K]> extends Array<infer U> ? U : never;

/**
 * Global BaseRepository — Single Persistence Gateway for the entire backend.
 *
 * Every domain repository (AuthRepository, CatalogRepository, CommerceRepository,
 * OperationsRepository, GrowthRepository, ConnectorsRepository, StorefrontRepository,
 * PlatformRepository) delegates ALL reads, writes, transactions, locks, and
 * idempotent executions through this class.
 *
 * Swapping PostgreSQL / local-disk for another database (MongoDB, MySQL, Drizzle,
 * Prisma, DynamoDB, etc.) only requires replacing this BaseRepository or the
 * injected IDatabaseAdapter implementation in CoreModule.
 */
@Injectable()
export class BaseRepository {
  constructor(
    @Inject(DATABASE_ADAPTER_TOKEN) private readonly adapter: IDatabaseAdapter,
  ) {}

  /**
   * Returns a read-only view of the underlying state snapshot.
   */
  readState(): Readonly<DatabaseState> {
    return this.adapter.getState();
  }

  /**
   * Refreshes the adapter's in-memory snapshot from the backing store if a newer version exists.
   */
  async refreshState(): Promise<void> {
    await this.adapter.refreshState();
  }

  /**
   * Reads all records from a named collection matching an optional predicate.
   */
  findAll<K extends CollectionKey>(
    collection: K,
    predicate?: (item: CollectionRecord<K>) => boolean,
  ): CollectionRecord<K>[] {
    const list = (this.adapter.getState()[collection] ?? []) as CollectionRecord<K>[];
    return predicate ? list.filter(predicate) : [...list];
  }

  /**
   * Finds the first record in a named collection matching the predicate.
   */
  findOne<K extends CollectionKey>(
    collection: K,
    predicate: (item: CollectionRecord<K>) => boolean,
  ): CollectionRecord<K> | undefined {
    const list = (this.adapter.getState()[collection] ?? []) as CollectionRecord<K>[];
    return list.find(predicate);
  }

  /**
   * Finds a record by `id` in a named collection (for collections whose items carry an `id` field).
   */
  findById<K extends CollectionKey>(
    collection: K,
    id: string,
  ): CollectionRecord<K> | undefined {
    return this.findOne(collection, (item) => (item as { id?: string }).id === id);
  }

  /**
   * Counts records in a named collection matching an optional predicate.
   */
  count<K extends CollectionKey>(
    collection: K,
    predicate?: (item: CollectionRecord<K>) => boolean,
  ): number {
    const list = (this.adapter.getState()[collection] ?? []) as CollectionRecord<K>[];
    if (!predicate) return list.length;
    let total = 0;
    for (const item of list) {
      if (predicate(item)) total += 1;
    }
    return total;
  }

  /**
   * Atomically inserts a single record into a named collection.
   */
  async create<K extends CollectionKey>(
    collection: K,
    record: CollectionRecord<K>,
    options: { prepend?: boolean } = {},
  ): Promise<CollectionRecord<K>> {
    return this.runInTransaction((draft) => {
      let arr = draft[collection] as unknown as CollectionRecord<K>[] | undefined;
      if (!arr) {
        arr = [];
        (draft as unknown as Record<string, unknown>)[collection] = arr;
      }
      if (options.prepend) {
        arr.unshift(record);
      } else {
        arr.push(record);
      }
      return record;
    });
  }

  /**
   * Atomically updates all records matching `predicate` in a named collection.
   */
  async updateWhere<K extends CollectionKey>(
    collection: K,
    predicate: (item: CollectionRecord<K>) => boolean,
    updater: (item: CollectionRecord<K>, draft: DatabaseState) => void,
  ): Promise<CollectionRecord<K>[]> {
    return this.runInTransaction((draft) => {
      const arr = (draft[collection] ?? []) as CollectionRecord<K>[];
      const matched: CollectionRecord<K>[] = [];
      for (const item of arr) {
        if (predicate(item)) {
          updater(item, draft);
          matched.push(item);
        }
      }
      return matched;
    });
  }

  /**
   * Atomically removes records matching `predicate` from a named collection.
   */
  async deleteWhere<K extends CollectionKey>(
    collection: K,
    predicate: (item: CollectionRecord<K>) => boolean,
  ): Promise<number> {
    return this.runInTransaction((draft) => {
      const arr = (draft[collection] ?? []) as CollectionRecord<K>[];
      let removed = 0;
      for (let i = arr.length - 1; i >= 0; i--) {
        if (predicate(arr[i])) {
          arr.splice(i, 1);
          removed += 1;
        }
      }
      return removed;
    });
  }

  /**
   * Executes a multi-entity write atomically with transactional rollback on error.
   */
  async runInTransaction<T>(work: (draft: DatabaseState) => T): Promise<T> {
    return this.adapter.mutate(work);
  }

  /**
   * Guarantees at-most-once execution for critical writes (checkout, payments, refunds, webhooks, AWB bookings).
   */
  async runIdempotent<T>(
    scope: string,
    idempotencyKey: string | undefined,
    work: () => Promise<T>,
    context?: { tenantId?: string; storeId?: string },
  ): Promise<IdempotentExecutionResult<T>> {
    return this.adapter.executeIdempotent(scope, idempotencyKey, work, context);
  }

  async checkHealth(): Promise<DatabaseHealthStatus> {
    return this.adapter.checkHealth();
  }

  getDriverName(): DatabaseDriverName {
    return this.adapter.getDriverName();
  }

  getStateVersion(): number {
    return this.adapter.getStateVersion();
  }

  onMutate(listener: () => void): () => void {
    return this.adapter.onMutate(listener);
  }

  async tryAcquireWorkerLock(lockId: number): Promise<boolean> {
    return this.adapter.tryAcquireWorkerLock(lockId);
  }

  async releaseWorkerLock(lockId: number): Promise<void> {
    return this.adapter.releaseWorkerLock(lockId);
  }

  async queryWithTenantRls<T extends Record<string, unknown>>(
    tenantId: string,
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    return this.adapter.queryWithTenantRls<T>(tenantId, sql, params);
  }

  /**
   * Executes keyset/cursor pagination directly against PostgreSQL under RLS,
   * avoiding OFFSET scans and full-collection memory loads at billion-row scale.
   */
  async queryCursorPaginated<T extends { id: string; created_at: Date | string }>(params: {
    tenantId: string;
    table: 'orders' | 'products' | 'customers' | 'stock_movements' | 'audit_logs';
    storeId?: string;
    limit?: number;
    cursorCreatedAt?: string;
    cursorId?: string;
  }): Promise<{ items: T[]; nextCursor: { createdAt: string; id: string } | null }> {
    const limit = Math.max(1, Math.min(200, Math.floor(params.limit ?? 50)));
    const conditions: string[] = ['tenant_id = $1'];
    const values: unknown[] = [params.tenantId];

    if (params.storeId) {
      values.push(params.storeId);
      conditions.push(`store_id = $${values.length}`);
    }
    if (params.cursorCreatedAt && params.cursorId) {
      values.push(params.cursorCreatedAt, params.cursorId);
      conditions.push(`(created_at, id) < ($${values.length - 1}::timestamptz, $${values.length})`);
    }

    values.push(limit + 1);
    const sql = `SELECT * FROM ${params.table} WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC, id DESC LIMIT $${values.length}`;
    const rows = await this.queryWithTenantRls<T>(params.tenantId, sql, values);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const last = items[items.length - 1];
    const nextCursor =
      hasMore && last
        ? {
            createdAt: last.created_at instanceof Date ? last.created_at.toISOString() : String(last.created_at),
            id: last.id,
          }
        : null;

    return { items, nextCursor };
  }
}

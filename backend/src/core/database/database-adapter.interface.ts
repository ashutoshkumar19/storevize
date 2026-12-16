import type { DatabaseState } from '../../../../shared/types';

export const DATABASE_ADAPTER_TOKEN = 'STOREVIZE_DATABASE_ADAPTER';

export type DatabaseDriverName = 'postgres' | 'custom';

export interface DatabaseHealthStatus {
  ok: boolean;
  driver: DatabaseDriverName;
  latencyMs: number;
}

export interface IdempotentExecutionResult<T> {
  value: T;
  replayed: boolean;
}

/**
 * Swappable persistence adapter contract.
 *
 * All database I/O in StoreVize flows through BaseRepository -> IDatabaseAdapter.
 * To migrate to another database engine (e.g. PostgreSQL Prisma/Drizzle, MongoDB,
 * MySQL, DynamoDB, or a test double), implement this interface and bind it to
 * DATABASE_ADAPTER_TOKEN in CoreModule — zero feature modules need to change.
 */
export interface IDatabaseAdapter {
  ensureInitialized(): Promise<void>;
  refreshState(): Promise<void>;
  getState(): DatabaseState;
  mutate<T>(fn: (draft: DatabaseState) => T): Promise<T>;
  executeIdempotent<T>(
    scope: string,
    key: string | undefined,
    fn: () => Promise<T>,
    context?: { tenantId?: string; storeId?: string },
  ): Promise<IdempotentExecutionResult<T>>;
  checkHealth(): Promise<DatabaseHealthStatus>;
  getDriverName(): DatabaseDriverName;
  getStateVersion(): number;
  onMutate(listener: () => void): () => void;
  tryAcquireWorkerLock(lockId: number): Promise<boolean>;
  releaseWorkerLock(lockId: number): Promise<void>;
  queryWithTenantRls<T extends Record<string, unknown>>(
    tenantId: string,
    sql: string,
    params?: unknown[],
  ): Promise<T[]>;
}

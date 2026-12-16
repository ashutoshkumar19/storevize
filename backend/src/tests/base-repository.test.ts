import assert from 'node:assert/strict';
import test from 'node:test';
import type { DatabaseState } from '../../../shared/types';
import type { IDatabaseAdapter } from '../core/database/database-adapter.interface';
import { createInitialSeedState } from '../core/database/seed-data';
import { BaseRepository } from '../core/repositories/base.repository';
import { DatabaseService } from '../core/database/database.service';
import { CatalogRepository } from '../modules/catalog/catalog.repository';

/**
 * Custom in-memory IDatabaseAdapter proving that BaseRepository and every
 * domain repository can swap database engines with zero feature code changes.
 */
class InMemoryCustomAdapter implements IDatabaseAdapter {
  private state: DatabaseState = createInitialSeedState();
  private version = 1;
  private readonly listeners = new Set<() => void>();
  private readonly idempotency = new Map<string, unknown>();

  async ensureInitialized(): Promise<void> {
    return;
  }

  async refreshState(): Promise<void> {
    return;
  }

  getState(): DatabaseState {
    return this.state;
  }

  async mutate<T>(fn: (draft: DatabaseState) => T): Promise<T> {
    const draft = structuredClone(this.state);
    const result = fn(draft);
    this.state = draft;
    this.version += 1;
    for (const l of this.listeners) l();
    return result;
  }

  async executeIdempotent<T>(scope: string, key: string | undefined, fn: () => Promise<T>) {
    if (!key) return { value: await fn(), replayed: false };
    const composite = `${scope}:${key}`;
    if (this.idempotency.has(composite)) {
      return { value: this.idempotency.get(composite) as T, replayed: true };
    }
    const value = await fn();
    this.idempotency.set(composite, value);
    return { value, replayed: false };
  }

  async checkHealth() {
    return { ok: true, driver: 'custom' as const, latencyMs: 0.1 };
  }

  getDriverName() {
    return 'custom' as const;
  }

  getStateVersion() {
    return this.version;
  }

  onMutate(listener: () => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async tryAcquireWorkerLock() {
    return true;
  }

  async releaseWorkerLock() {
    return;
  }

  async queryWithTenantRls<T extends Record<string, unknown>>() {
    return [] as T[];
  }
}

test('BaseRepository supports swappable IDatabaseAdapter with full CRUD, transactions, and rollback', async () => {
  const adapter = new InMemoryCustomAdapter();
  const baseRepo = new BaseRepository(adapter);

  assert.equal(baseRepo.getDriverName(), 'custom');
  const health = await baseRepo.checkHealth();
  assert.equal(health.ok, true);
  assert.equal(health.driver, 'custom');

  const initialStores = baseRepo.findAll('stores');
  assert.ok(initialStores.length >= 2);
  const firstStore = baseRepo.findById('stores', initialStores[0].id);
  assert.equal(firstStore?.id, initialStores[0].id);

  // Domain repository works seamlessly on top of the custom adapter via BaseRepository
  const catalogRepo = new CatalogRepository(baseRepo);
  const products = catalogRepo.findProductsByStore(initialStores[0].id, initialStores[0].tenantId);
  assert.ok(products.length > 0);

  // Create + Update + Delete through BaseRepository generic methods
  let mutationNotifications = 0;
  const unsubscribe = baseRepo.onMutate(() => {
    mutationNotifications += 1;
  });

  await baseRepo.create('featureFlags', {
    key: 'test_swappable_db_flag',
    label: 'Swappable DB Test',
    description: 'Unit test flag',
    enabled: true,
  });
  assert.equal(baseRepo.findOne('featureFlags', (f) => f.key === 'test_swappable_db_flag')?.enabled, true);

  await baseRepo.updateWhere(
    'featureFlags',
    (f) => f.key === 'test_swappable_db_flag',
    (f) => {
      f.enabled = false;
    },
  );
  assert.equal(baseRepo.findOne('featureFlags', (f) => f.key === 'test_swappable_db_flag')?.enabled, false);

  const removed = await baseRepo.deleteWhere('featureFlags', (f) => f.key === 'test_swappable_db_flag');
  assert.equal(removed, 1);
  assert.equal(baseRepo.findOne('featureFlags', (f) => f.key === 'test_swappable_db_flag'), undefined);
  assert.equal(mutationNotifications, 3);
  unsubscribe();

  // Transactional rollback preserves prior state when an error is thrown
  const beforeCount = baseRepo.count('categories');
  await assert.rejects(
    baseRepo.runInTransaction((draft) => {
      draft.categories.push({
        id: 'cat_rollback_test',
        storeId: initialStores[0].id,
        tenantId: initialStores[0].tenantId,
        name: 'Should Rollback',
        slug: 'should-rollback',
        parentId: null,
        description: '',
        sortOrder: 99,
      });
      throw new Error('Simulated DB failure');
    }),
    /Simulated DB failure/,
  );
  assert.equal(baseRepo.count('categories'), beforeCount);

  // Idempotent execution runs work exactly once per key
  let executions = 0;
  const firstRun = await baseRepo.runIdempotent('test-scope', 'idem-1', async () => {
    executions += 1;
    return { orderId: 'ord_test_1' };
  });
  const secondRun = await baseRepo.runIdempotent('test-scope', 'idem-1', async () => {
    executions += 1;
    return { orderId: 'ord_test_2' };
  });
  assert.equal(executions, 1);
  assert.equal(firstRun.replayed, false);
  assert.equal(secondRun.replayed, true);
  assert.deepEqual(secondRun.value, { orderId: 'ord_test_1' });
});

test('DatabaseService strictly requires PostgreSQL and refuses local-disk fallback', async () => {
  const prevUrl = process.env.DATABASE_URL;
  const prevHost = process.env.PGHOST;
  delete process.env.DATABASE_URL;
  delete process.env.PGHOST;
  try {
    const db = new DatabaseService();
    await assert.rejects(db.ensureInitialized(), /PostgreSQL is required/i);
  } finally {
    if (prevUrl !== undefined) process.env.DATABASE_URL = prevUrl;
    if (prevHost !== undefined) process.env.PGHOST = prevHost;
  }
});

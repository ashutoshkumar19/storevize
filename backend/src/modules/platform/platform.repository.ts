import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseState } from '../../../../shared/types';
import { BaseRepository } from '../../core/repositories/base.repository';

@Injectable()
export class PlatformRepository {
  constructor(@Inject(BaseRepository) private readonly baseRepo: BaseRepository) {}

  checkHealth() {
    return this.baseRepo.checkHealth();
  }

  getDriverName() {
    return this.baseRepo.getDriverName();
  }

  getStateVersion() {
    return this.baseRepo.getStateVersion();
  }

  getMetricsCounts() {
    return {
      stores: this.baseRepo.count('stores'),
      products: this.baseRepo.count('products'),
      orders: this.baseRepo.count('orders'),
      queuedJobs: this.baseRepo.count('backgroundJobs', (j) => j.status === 'queued'),
      deadLetterJobs: this.baseRepo.count('backgroundJobs', (j) => j.status === 'failed'),
    };
  }

  getOverviewSnapshot() {
    const state = this.baseRepo.readState();
    return {
      counts: {
        tenants: state.tenants.length,
        stores: state.stores.length,
        users: state.users.length,
        products: state.products.length,
        orders: state.orders.length,
        queuedJobs: state.backgroundJobs.filter((j) => j.status === 'queued').length,
      },
      tenants: state.tenants,
      stores: state.stores,
      users: state.users.map(({ passwordHash: _h, passwordSalt: _s, ...u }) => u),
      backgroundJobs: state.backgroundJobs.slice(0, 30),
      auditLogs: state.auditLogs.slice(0, 40),
      featureFlags: state.featureFlags,
    };
  }

  runTransaction<T>(work: (draft: DatabaseState) => T): Promise<T> {
    return this.baseRepo.runInTransaction(work);
  }
}

import { Inject, Injectable } from '@nestjs/common';
import type { Category, DatabaseState, Product } from '../../../../shared/types';
import { BaseRepository } from '../../core/repositories/base.repository';

@Injectable()
export class CatalogRepository {
  constructor(@Inject(BaseRepository) private readonly baseRepo: BaseRepository) {}

  findProductsByStore(storeId: string, tenantId: string): Product[] {
    return this.baseRepo.findAll('products', (p) => p.storeId === storeId && p.tenantId === tenantId);
  }

  findCategoriesByStore(storeId: string, tenantId: string): Category[] {
    return this.baseRepo.findAll('categories', (c) => c.storeId === storeId && c.tenantId === tenantId);
  }

  runTransaction<T>(work: (draft: DatabaseState) => T): Promise<T> {
    return this.baseRepo.runInTransaction(work);
  }
}

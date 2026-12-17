import { Inject, Injectable } from '@nestjs/common';
import type { Customer, DatabaseState, Order, PosHeldCart, PosServiceOrder, Product, ReturnRma, TaxRule, Warehouse } from '../../../../shared/types';
import { BaseRepository } from '../../core/repositories/base.repository';

@Injectable()
export class CommerceRepository {
  constructor(@Inject(BaseRepository) private readonly baseRepo: BaseRepository) {}

  findOrdersByStore(storeId: string, tenantId: string): Order[] {
    return this.baseRepo.findAll('orders', (o) => o.storeId === storeId && o.tenantId === tenantId);
  }

  findReturnsByStore(storeId: string, tenantId: string): ReturnRma[] {
    return this.baseRepo.findAll('returns', (r) => r.storeId === storeId && r.tenantId === tenantId);
  }

  findPosSessionsByStore(storeId: string) {
    return this.baseRepo.findAll('posSessions', (s) => s.storeId === storeId);
  }

  findPosHeldCartsByStore(storeId: string): PosHeldCart[] {
    return this.baseRepo.findAll('posHeldCarts', (c) => c.storeId === storeId);
  }

  findPosServiceOrdersByStore(storeId: string): PosServiceOrder[] {
    return this.baseRepo.findAll('posServiceOrders', (s) => s.storeId === storeId);
  }

  findCustomersByStore(storeId: string, tenantId: string): Customer[] {
    return this.baseRepo.findAll('customers', (c) => c.storeId === storeId && c.tenantId === tenantId);
  }

  findTaxRulesByStore(storeId: string, tenantId: string): TaxRule[] {
    return this.baseRepo.findAll('taxRules', (t) => t.storeId === storeId && t.tenantId === tenantId && t.active);
  }

  findWarehousesByStore(storeId: string): Warehouse[] {
    return this.baseRepo.findAll('warehouses', (w) => w.storeId === storeId);
  }

  findActiveProductsByStore(storeId: string): Product[] {
    return this.baseRepo.findAll('products', (p) => p.storeId === storeId && p.status === 'active');
  }

  findRecentPosOrders(storeId: string, limit = 15): Order[] {
    return this.baseRepo.findAll('orders', (o) => o.storeId === storeId && o.channel === 'pos').slice(0, limit);
  }

  runTransaction<T>(work: (draft: DatabaseState) => T): Promise<T> {
    return this.baseRepo.runInTransaction(work);
  }

  runIdempotent<T>(scope: string, key: string | undefined, work: () => Promise<T>) {
    return this.baseRepo.runIdempotent(scope, key, work);
  }
}

import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseState } from '../../../../shared/types';
import { BaseRepository } from '../../core/repositories/base.repository';

@Injectable()
export class OperationsRepository {
  constructor(@Inject(BaseRepository) private readonly baseRepo: BaseRepository) {}

  getInventorySnapshot(storeId: string, tenantId: string) {
    const warehouses = this.baseRepo.findAll('warehouses', (w) => w.storeId === storeId && w.tenantId === tenantId);
    const warehouseIds = new Set(warehouses.map((w) => w.id));
    return {
      warehouses,
      warehouseStocks: this.baseRepo.findAll('warehouseStocks', (ws) => warehouseIds.has(ws.warehouseId)),
      movements: this.baseRepo.findAll('stockMovements', (m) => m.storeId === storeId && m.tenantId === tenantId).slice(0, 40),
      suppliers: this.baseRepo.findAll('suppliers', (s) => s.storeId === storeId && s.tenantId === tenantId),
      purchaseOrders: this.baseRepo.findAll('purchaseOrders', (po) => po.storeId === storeId && po.tenantId === tenantId),
      products: this.baseRepo.findAll('products', (p) => p.storeId === storeId && p.tenantId === tenantId),
      inventoryUnits: this.baseRepo.findAll('inventoryUnits', (iu) => iu.storeId === storeId && iu.tenantId === tenantId),
    };
  }

  findCustomersByStore(storeId: string, tenantId: string) {
    return this.baseRepo.findAll('customers', (c) => c.storeId === storeId && c.tenantId === tenantId);
  }

  findCustomerById(customerId: string, storeId: string, tenantId: string) {
    return this.baseRepo.findOne('customers', (c) => c.id === customerId && c.storeId === storeId && c.tenantId === tenantId);
  }

  findWishlistsByStore(storeId: string) {
    return this.baseRepo.findAll('wishlists', (w) => w.storeId === storeId);
  }

  findSupportTicketsByStore(storeId: string, tenantId: string) {
    return this.baseRepo.findAll('supportTickets', (t) => t.storeId === storeId && t.tenantId === tenantId);
  }

  findOrdersForCustomer(storeId: string, tenantId: string, customerId: string, customerEmail: string) {
    const emailLower = customerEmail.toLowerCase();
    return this.baseRepo.findAll(
      'orders',
      (o) =>
        o.storeId === storeId &&
        o.tenantId === tenantId &&
        (o.customerId === customerId || o.customerEmail.toLowerCase() === emailLower),
    );
  }

  findTicketsForCustomer(storeId: string, tenantId: string, customerEmail: string) {
    const emailLower = customerEmail.toLowerCase();
    return this.baseRepo.findAll(
      'supportTickets',
      (t) => t.storeId === storeId && t.tenantId === tenantId && t.customerEmail.toLowerCase() === emailLower,
    );
  }

  getB2bAndSubscriptionsSnapshot(storeId: string, tenantId: string) {
    return {
      companies: this.baseRepo.findAll('b2bCompanies', (c) => c.storeId === storeId && c.tenantId === tenantId),
      quotes: this.baseRepo.findAll('b2bQuotes', (q) => q.storeId === storeId && q.tenantId === tenantId),
      subscriptions: this.baseRepo.findAll('subscriptions', (s) => s.storeId === storeId && s.tenantId === tenantId),
    };
  }

  runTransaction<T>(work: (draft: DatabaseState) => T): Promise<T> {
    return this.baseRepo.runInTransaction(work);
  }
}

import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseState } from '../../../../shared/types';
import { BaseRepository } from '../../core/repositories/base.repository';

@Injectable()
export class ConnectorsRepository {
  constructor(@Inject(BaseRepository) private readonly baseRepo: BaseRepository) {}

  findStoreBySlug(slug: string) {
    return this.baseRepo.findOne('stores', (s) => s.slug === slug);
  }

  findStoreConnectors(storeId: string, tenantId: string) {
    return this.baseRepo.findAll(
      'connectorConfigs',
      (c) => c.storeId === storeId && c.tenantId === tenantId,
    );
  }

  findShipmentById(shipmentId: string, storeId: string, tenantId: string) {
    return this.baseRepo.findOne(
      'logisticsShipments',
      (s) => s.id === shipmentId && s.storeId === storeId && s.tenantId === tenantId,
    );
  }

  getStoreConnectorWorkspace(storeId: string, tenantId: string) {
    return {
      storeOrders: this.baseRepo.findAll('orders', (o) => o.storeId === storeId && o.tenantId === tenantId),
      listings: this.baseRepo.findAll('marketplaceListings', (l) => l.storeId === storeId && l.tenantId === tenantId),
      shipments: this.baseRepo.findAll('logisticsShipments', (s) => s.storeId === storeId && s.tenantId === tenantId),
      manifests: this.baseRepo.findAll('logisticsManifests', (m) => m.storeId === storeId && m.tenantId === tenantId),
      codRemittances: this.baseRepo.findAll('codRemittances', (r) => r.storeId === storeId && r.tenantId === tenantId),
      syncLogs: this.baseRepo
        .findAll('connectorSyncLogs', (l) => l.storeId === storeId && l.tenantId === tenantId)
        .slice(0, 60),
      warehouses: this.baseRepo.findAll('warehouses', (w) => w.storeId === storeId && w.tenantId === tenantId),
    };
  }

  findActiveProducts(storeId: string, tenantId: string) {
    return this.baseRepo.findAll(
      'products',
      (p) => p.storeId === storeId && p.tenantId === tenantId && p.status === 'active',
    );
  }

  listCurrencies() {
    return this.baseRepo.findAll('currencies');
  }

  runTransaction<T>(work: (draft: DatabaseState) => T): Promise<T> {
    return this.baseRepo.runInTransaction(work);
  }

  runIdempotent<T>(scope: string, key: string | undefined, work: () => Promise<T>) {
    return this.baseRepo.runIdempotent(scope, key, work);
  }
}

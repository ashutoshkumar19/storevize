import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseState } from '../../../../shared/types';
import { BaseRepository } from '../../core/repositories/base.repository';

@Injectable()
export class GrowthRepository {
  constructor(@Inject(BaseRepository) private readonly baseRepo: BaseRepository) {}

  findAnalyticsInputs(storeId: string, tenantId: string, cutoffMs: number) {
    return {
      orders: this.baseRepo.findAll(
        'orders',
        (o) => o.storeId === storeId && o.tenantId === tenantId && new Date(o.createdAt).getTime() >= cutoffMs,
      ),
      products: this.baseRepo.findAll('products', (p) => p.storeId === storeId && p.tenantId === tenantId),
      categories: this.baseRepo.findAll('categories', (c) => c.storeId === storeId && c.tenantId === tenantId),
    };
  }

  findThemeConfig(storeId: string, tenantId: string) {
    return this.baseRepo.findOne('themeConfigs', (t) => t.storeId === storeId && t.tenantId === tenantId);
  }

  getMarketingSnapshot(storeId: string, tenantId: string) {
    return {
      discounts: this.baseRepo.findAll('discounts', (d) => d.storeId === storeId && d.tenantId === tenantId),
      giftCards: this.baseRepo.findAll('giftCards', (g) => g.storeId === storeId && g.tenantId === tenantId),
      cmsPages: this.baseRepo.findAll('cmsPages', (p) => p.storeId === storeId && p.tenantId === tenantId),
    };
  }

  getIntegrationsSnapshot(storeId: string, tenantId: string) {
    return {
      paymentGateways: this.baseRepo.findAll('paymentGateways', (p) => p.storeId === storeId),
      shippingZones: this.baseRepo.findAll('shippingZones', (z) => z.storeId === storeId && z.tenantId === tenantId),
      taxRules: this.baseRepo.findAll('taxRules', (t) => t.storeId === storeId && t.tenantId === tenantId),
      salesChannels: this.baseRepo.findAll('salesChannels', (c) => c.storeId === storeId),
      apiKeys: this.baseRepo.findAll('apiKeys', (k) => k.storeId === storeId && k.tenantId === tenantId),
      webhooks: this.baseRepo.findAll('webhooks', (w) => w.storeId === storeId && w.tenantId === tenantId),
      automationRules: this.baseRepo.findAll('automationRules', (r) => r.storeId === storeId && r.tenantId === tenantId),
      automationLogs: this.baseRepo.findAll('automationLogs', (l) => l.storeId === storeId).slice(0, 30),
      currencies: this.baseRepo.findAll('currencies'),
    };
  }

  runTransaction<T>(work: (draft: DatabaseState) => T): Promise<T> {
    return this.baseRepo.runInTransaction(work);
  }
}

import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseState, Store } from '../../../../shared/types';
import { BaseRepository } from '../../core/repositories/base.repository';

@Injectable()
export class StorefrontRepository {
  constructor(@Inject(BaseRepository) private readonly baseRepo: BaseRepository) {}

  findPublishedStores(): Store[] {
    return this.baseRepo.findAll('stores', (s) => s.published);
  }

  countActiveProducts(storeId: string): number {
    return this.baseRepo.count('products', (p) => p.storeId === storeId && p.status === 'active');
  }

  findPublishedStoreBySlug(slug: string): Store | undefined {
    return this.baseRepo.findOne('stores', (s) => s.slug === slug && s.published);
  }

  findAnyStoreBySlug(slug: string): Store | undefined {
    return this.baseRepo.findOne('stores', (s) => s.slug === slug);
  }

  findPublishedStoreByHost(hostname: string): {
    store: Store;
    domainRecord?: import('../../../../shared/types').CustomDomainRecord;
    redirectTo?: string;
  } | null {
    const clean = hostname.trim().toLowerCase().replace(/:\d+$/, '').replace(/\.+$/, '');
    if (!clean || clean === 'localhost' || clean === '127.0.0.1') return null;

    const bare = clean.startsWith('www.') ? clean.slice(4) : clean;
    const withWww = clean.startsWith('www.') ? clean : `www.${clean}`;

    const domainMatch = this.baseRepo.findOne('customDomains', (d) => {
      if (d.verificationStatus !== 'verified') return false;
      const h = d.hostname.toLowerCase();
      if (h === clean) return true;
      if (d.domainType === 'apex' && (h === bare || withWww === `www.${h}`)) {
        return clean === `www.${h}`;
      }
      return false;
    });

    if (domainMatch) {
      const store = this.baseRepo.findOne('stores', (s) => s.id === domainMatch.storeId && s.published);
      if (!store) return null;
      let redirectTo: string | undefined;
      if (domainMatch.domainType === 'apex') {
        if (domainMatch.redirectMode === 'www_to_apex' && clean === `www.${domainMatch.hostname.toLowerCase()}`) {
          redirectTo = domainMatch.hostname;
        } else if (domainMatch.redirectMode === 'apex_to_www' && clean === domainMatch.hostname.toLowerCase()) {
          redirectTo = `www.${domainMatch.hostname}`;
        }
      }
      return { store, domainRecord: domainMatch, redirectTo };
    }

    const legacyStore = this.baseRepo.findOne(
      'stores',
      (s) => s.published && Boolean(s.customDomain) && s.customDomain.trim().toLowerCase() === clean,
    );
    return legacyStore ? { store: legacyStore } : null;
  }

  getStorefrontBundle(store: Store) {
    return {
      themeConfig: this.baseRepo.findOne('themeConfigs', (t) => t.storeId === store.id && t.tenantId === store.tenantId),
      products: this.baseRepo.findAll(
        'products',
        (p) => p.storeId === store.id && p.tenantId === store.tenantId && p.status === 'active',
      ),
      categories: this.baseRepo.findAll('categories', (c) => c.storeId === store.id && c.tenantId === store.tenantId),
      reviews: this.baseRepo.findAll('reviews', (r) => r.storeId === store.id),
      cmsPages: this.baseRepo.findAll(
        'cmsPages',
        (c) => c.storeId === store.id && c.tenantId === store.tenantId && c.status === 'published',
      ),
      shippingZones: this.baseRepo.findAll('shippingZones', (z) => z.storeId === store.id && z.tenantId === store.tenantId),
      paymentGateways: this.baseRepo.findAll('paymentGateways', (pg) => pg.storeId === store.id && pg.enabled),
      currencies: this.baseRepo.findAll(
        'currencies',
        (c) => store.supportedCurrencies.includes(c.code) || c.code === store.defaultCurrency,
      ),
      compatibility: this.baseRepo.findAll(
        'productCompatibility',
        (pc) => pc.storeId === store.id && pc.tenantId === store.tenantId,
      ),
    };
  }

  getAllCurrencies() {
    return this.baseRepo.findAll('currencies');
  }

  findActiveProductsByStore(storeId: string, tenantId: string) {
    return this.baseRepo.findAll(
      'products',
      (p) => p.storeId === storeId && p.tenantId === tenantId && p.status === 'active',
    );
  }

  findCustomerByEmail(storeId: string, tenantId: string, email: string) {
    const norm = email.trim().toLowerCase();
    return this.baseRepo.findOne(
      'customers',
      (c) => c.storeId === storeId && c.tenantId === tenantId && c.email.toLowerCase() === norm,
    );
  }

  findCustomerById(storeId: string, tenantId: string, customerId: string) {
    return this.baseRepo.findOne(
      'customers',
      (c) => c.storeId === storeId && c.tenantId === tenantId && c.id === customerId,
    );
  }

  findReturnsByStoreAndOrders(storeId: string, orderIds: Set<string>) {
    return this.baseRepo.findAll('returns', (r) => r.storeId === storeId && orderIds.has(r.orderId));
  }

  findSubscriptionsByCustomer(storeId: string, customerId: string) {
    return this.baseRepo.findAll('subscriptions', (s) => s.storeId === storeId && s.customerId === customerId);
  }

  findActiveProduct(productId: string, storeId: string, tenantId: string) {
    return this.baseRepo.findOne(
      'products',
      (p) => p.id === productId && p.storeId === storeId && p.tenantId === tenantId && p.status === 'active',
    );
  }

  findCurrencyByCode(code: string) {
    return this.baseRepo.findOne('currencies', (c) => c.code === code);
  }

  findGiftCardByCode(storeId: string, tenantId: string, code: string) {
    const upper = code.trim().toUpperCase();
    return this.baseRepo.findOne(
      'giftCards',
      (g) => g.storeId === storeId && g.tenantId === tenantId && g.code.toUpperCase() === upper,
    );
  }

  getCheckoutRules(storeId: string, tenantId: string) {
    return {
      discounts: this.baseRepo.findAll('discounts', (d) => d.storeId === storeId && d.tenantId === tenantId),
      shippingZones: this.baseRepo.findAll('shippingZones', (z) => z.storeId === storeId && z.tenantId === tenantId),
      taxRules: this.baseRepo.findAll('taxRules', (t) => t.storeId === storeId && t.tenantId === tenantId),
    };
  }

  findOrderById(orderId: string, storeId: string, tenantId: string) {
    return this.baseRepo.findOne('orders', (o) => o.id === orderId && o.storeId === storeId && o.tenantId === tenantId);
  }

  findPaymentGateway(storeId: string, provider: string) {
    return this.baseRepo.findOne('paymentGateways', (g) => g.storeId === storeId && g.provider === provider);
  }

  findCustomerOrders(storeId: string, tenantId: string, normEmail: string, normOrder?: string) {
    return this.baseRepo
      .findAll('orders', (o) => {
        if (o.storeId !== storeId || o.tenantId !== tenantId) return false;
        if (o.customerEmail.toLowerCase() !== normEmail) return false;
        if (normOrder && o.orderNumber.toUpperCase() !== normOrder) return false;
        return true;
      })
      .slice(0, 25);
  }

  runTransaction<T>(work: (draft: DatabaseState) => T): Promise<T> {
    return this.baseRepo.runInTransaction(work);
  }

  runIdempotent<T>(
    scope: string,
    key: string | undefined,
    work: () => Promise<T>,
    context?: { tenantId?: string; storeId?: string },
  ) {
    return this.baseRepo.runIdempotent(scope, key, work, context);
  }

  queryWithTenantRls<T extends Record<string, unknown>>(tenantId: string, sql: string, params: unknown[] = []) {
    return this.baseRepo.queryWithTenantRls<T>(tenantId, sql, params);
  }
}

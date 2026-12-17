import assert from 'node:assert/strict';
import test from 'node:test';
import type { DatabaseState } from '../../../shared/types';
import type { IDatabaseAdapter } from '../core/database/database-adapter.interface';
import { StorefrontCacheService } from '../core/cache/storefront-cache.service';
import { createInitialSeedState } from '../core/database/seed-data';
import { MetricsService } from '../core/observability/metrics.service';
import { BaseRepository } from '../core/repositories/base.repository';
import { VaultService } from '../core/security/vault.service';
import { AuthRepository } from '../modules/auth/auth.repository';
import { AuthService } from '../modules/auth/auth.service';
import { CatalogRepository } from '../modules/catalog/catalog.repository';
import { CatalogService } from '../modules/catalog/catalog.service';
import { CommerceRepository } from '../modules/commerce/commerce.repository';
import { CommerceService } from '../modules/commerce/commerce.service';
import { GrowthRepository } from '../modules/growth/growth.repository';
import { GrowthService } from '../modules/growth/growth.service';
import { IndustryRepository } from '../modules/industry/industry.repository';
import { IndustryService } from '../modules/industry/industry.service';
import { OperationsRepository } from '../modules/operations/operations.repository';
import { OperationsService } from '../modules/operations/operations.service';
import { StorefrontRepository } from '../modules/storefront/storefront.repository';
import { StorefrontService } from '../modules/storefront/storefront.service';

class TestMemoryAdapter implements IDatabaseAdapter {
  private state: DatabaseState = createInitialSeedState();
  private version = 1;
  private readonly listeners = new Set<() => void>();
  private readonly idempotency = new Map<string, unknown>();

  async ensureInitialized() {}
  async refreshState() {}
  getState() { return this.state; }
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
    const k = `${scope}:${key}`;
    if (this.idempotency.has(k)) return { value: this.idempotency.get(k) as T, replayed: true };
    const value = await fn();
    this.idempotency.set(k, value);
    return { value, replayed: false };
  }
  async checkHealth() { return { ok: true, driver: 'custom' as const, latencyMs: 0.1 }; }
  getDriverName() { return 'custom' as const; }
  getStateVersion() { return this.version; }
  onMutate(l: () => void) { this.listeners.add(l); return () => this.listeners.delete(l); }
  async tryAcquireWorkerLock() { return true; }
  async releaseWorkerLock() {}
  async queryWithTenantRls<T = Record<string, unknown>>() { return [] as T[]; }
}

function createServices() {
  const baseRepo = new BaseRepository(new TestMemoryAdapter());
  const authRepo = new AuthRepository(baseRepo);
  const auth = new AuthService(authRepo);
  const industryRepo = new IndustryRepository(baseRepo);
  const industry = new IndustryService(industryRepo, auth);
  const catalog = new CatalogService(new CatalogRepository(baseRepo), auth, industryRepo);
  const ops = new OperationsService(new OperationsRepository(baseRepo), auth);
  const cache = new StorefrontCacheService();
  const vault = new VaultService();
  const commerce = new CommerceService(new CommerceRepository(baseRepo), auth, industryRepo, cache);
  const growth = new GrowthService(new GrowthRepository(baseRepo), auth, vault);
  const storefront = new StorefrontService(
    new StorefrontRepository(baseRepo),
    cache,
    new MetricsService(),
    vault,
    auth,
    industryRepo,
  );
  return { baseRepo, auth, industry, catalog, ops, commerce, growth, storefront };
}

test('end-to-end automotive store provisioning, compatibility search, custom pages & industry POS', async () => {
  const { baseRepo, auth, industry, catalog, commerce, growth, storefront } = createServices();
  const owner = baseRepo.findAll('users')[0];

  // 1. Provision an Automotive store
  const created = await auth.createStore(owner, {
    name: 'Apex Auto Spares',
    slug: 'apex-auto',
    country: 'US',
    defaultCurrency: 'USD',
    defaultLocale: 'en-US',
    activeThemeId: 'oem-parts-hub',
    industryId: 'automotive',
    seedCategories: true,
  });
  const store = created.store;
  assert.equal(store.industryId, 'automotive');
  const activeOwner = baseRepo.findAll('users').find((u) => u.id === owner.id)!;

  const cfgRes = industry.getStoreConfiguration(activeOwner, store.id);
  assert.ok(cfgRes.config.attributeDefinitions.some((a) => a.key === 'oem_part_number'));
  assert.ok(cfgRes.config.posProfile.enabledModules.includes('service_bay'));

  // 2. Customize configuration & add a custom field
  await industry.updateStoreConfiguration(activeOwner, store.id, {
    attributeDefinitions: [
      ...cfgRes.config.attributeDefinitions,
      {
        key: 'torque_spec',
        label: 'Torque Spec',
        groupId: 'powertrain',
        type: 'text',
        enabled: true,
        filterable: true,
        sortOrder: 99,
      },
    ],
  });

  // 3. Create automotive product with fitment compatibility & variants
  const { product: brakePad } = await catalog.createProduct(activeOwner, store.id, {
    title: 'Ceramic Brake Pad Kit',
    sku: 'BRK-CIVIC-01',
    price: 89,
    stock: 12,
    attributes: {
      brand: 'Brembo',
      oem_part_number: 'OEM-45022',
      make: 'Honda',
      model: 'Civic',
      manufacturing_year: '2022',
      fuel_type: 'Petrol',
    },
    compatibility: [
      { dimensionType: 'vehicle', make: 'Honda', model: 'Civic', yearFrom: 2019, yearTo: 2024 },
    ],
    variants: [
      { id: 'v_front', sku: 'BRK-CIVIC-F', barcode: '111222', title: 'Front Axle', options: { Position: 'Front' }, price: 89, costPrice: 40, stock: 7, weightKg: 2.1 },
      { id: 'v_rear', sku: 'BRK-CIVIC-R', barcode: '111223', title: 'Rear Axle', options: { Position: 'Rear' }, price: 79, costPrice: 35, stock: 5, weightKg: 1.8 },
    ],
  });

  // 4. Server-side faceted & vehicle compatibility search
  const hit = storefront.searchCatalog('apex-auto', {
    compatMake: 'Honda',
    compatModel: 'Civic',
    compatYear: '2021',
    facets: JSON.stringify({ fuel_type: ['Petrol'] }),
  });
  assert.equal(hit.items.length, 1);
  assert.equal(hit.items[0].id, brakePad.id);

  const miss = storefront.searchCatalog('apex-auto', {
    compatMake: 'Toyota',
    compatModel: 'Camry',
    compatYear: '2021',
  });
  assert.equal(miss.items.length, 0);

  // 5. Create custom page with placements and verify storefront delivery
  await growth.saveCmsPage(activeOwner, store.id, {
    title: 'Warranty & Core Return Policy',
    slug: 'warranty-core-return',
    kind: 'policy',
    status: 'published',
    content: '24-month replacement warranty on all OEM brake kits.',
    placements: ['header', 'pdp_callout', 'checkout_notice'],
  });

  const sfBundle = await storefront.getStorefront('apex-auto');
  assert.ok((sfBundle.payload?.cmsPages as Array<{ slug: string }>).some((p) => p.slug === 'warranty-core-return'));
  assert.equal((sfBundle.payload?.industryConfig as { industryId: string }).industryId, 'automotive');

  // 6. POS workflows: open shift, checkout variant, hold cart, exchange, service bay, close & reconcile
  const { session } = await commerce.openOrCloseSession(activeOwner, store.id, { action: 'open', openingFloat: 200 });
  const { order: posOrder } = await commerce.createPosOrder(activeOwner, store.id, {
    items: [{ productId: brakePad.id, variantId: 'v_front', quantity: 2 }],
    paymentMethod: 'pos_cash',
    context: { VehicleMake: 'Honda', VehicleModel: 'Civic', VehicleYear: '2022' },
  });
  assert.equal(posOrder.items[0].variantId, 'v_front');
  assert.equal(posOrder.total, 178);

  const { heldCart } = await commerce.holdPosCart(activeOwner, store.id, {
    label: 'Bay 2 Civic',
    items: [{ productId: brakePad.id, variantId: 'v_rear', title: 'Brake Rear', sku: 'BRK-CIVIC-R', unitPrice: 79, quantity: 1 }],
  });
  assert.equal(heldCart.label, 'Bay 2 Civic');

  const exch = await commerce.processPosExchange(activeOwner, store.id, {
    originalOrderId: posOrder.id,
    returnItems: [{ productId: brakePad.id, variantId: 'v_front', quantity: 1 }],
    replacementItems: [{ productId: brakePad.id, variantId: 'v_rear', quantity: 1 }],
  });
  assert.equal(exch.netDifference, -10);

  const { serviceOrder } = await commerce.createPosServiceOrder(activeOwner, store.id, {
    customerName: 'Alex Mercer',
    kind: 'service_bay',
    intakeDetails: { Vehicle: '2022 Honda Civic' },
    items: [{ title: 'Front Brake Pad Install', quantity: 1, unitPrice: 120 }],
    depositPaid: 40,
  });
  assert.equal(serviceOrder.status, 'intake');

  const { session: closed } = await commerce.openOrCloseSession(activeOwner, store.id, {
    action: 'close',
    sessionId: session.id,
    countedCash: 368,
  });
  assert.equal(closed.status, 'closed');
  assert.equal(closed.cashVariance, 0);

  // 7. Duplicate POS line-item oversell protection & unpublished store search isolation
  await assert.rejects(
    () =>
      commerce.createPosOrder(activeOwner, store.id, {
        items: [
          { productId: brakePad.id, variantId: 'v_front', quantity: 4 },
          { productId: brakePad.id, variantId: 'v_front', quantity: 4 },
        ],
        paymentMethod: 'pos_cash',
      }),
    /Insufficient/,
  );

  await auth.updateStore(activeOwner, store.id, { published: false });
  assert.throws(() => storefront.searchCatalog('apex-auto', {}), /not found/i);
});

import type { Pool, PoolClient } from 'pg';
import type {
  CurrencyRate,
  DatabaseState,
  FeatureFlag,
  Product,
  Order,
  Customer,
  WarehouseStock,
} from '../../../../shared/types';

/**
 * Computes added/updated items and deleted keys between two arrays using a key selector.
 * Returns { upserts, deletedKeys, changed } so unchanged collections emit zero SQL queries.
 */
function diffByKey<T>(
  prev: readonly T[] | undefined,
  next: readonly T[] | undefined,
  getKey: (item: T) => string,
): { upserts: T[]; deletedKeys: string[]; changed: boolean } {
  const nextArr = next ?? [];
  if (!prev) {
    return { upserts: [...nextArr], deletedKeys: [], changed: nextArr.length > 0 };
  }
  if (prev === nextArr) {
    return { upserts: [], deletedKeys: [], changed: false };
  }

  const prevMap = new Map<string, string>();
  for (const item of prev) {
    prevMap.set(getKey(item), JSON.stringify(item));
  }

  const nextKeys = new Set<string>();
  const upserts: T[] = [];
  for (const item of nextArr) {
    const key = getKey(item);
    nextKeys.add(key);
    const prevJson = prevMap.get(key);
    if (prevJson === undefined || prevJson !== JSON.stringify(item)) {
      upserts.push(item);
    }
  }

  const deletedKeys: string[] = [];
  for (const key of prevMap.keys()) {
    if (!nextKeys.has(key)) {
      deletedKeys.push(key);
    }
  }

  return {
    upserts,
    deletedKeys,
    changed: upserts.length > 0 || deletedKeys.length > 0,
  };
}

/**
 * Helper to sync a payload-backed store-scoped table using delta-only upserts & deletes.
 */
async function syncPayloadTable<T extends { id: string }>(
  client: PoolClient,
  table: string,
  prev: readonly T[] | undefined,
  next: readonly T[] | undefined,
  buildRow: (item: T) => { cols: string[]; vals: unknown[]; conflictUpdate: string },
  options: { appendOnly?: boolean } = {},
): Promise<void> {
  const { upserts, deletedKeys, changed } = diffByKey(prev, next, (x) => x.id);
  if (!changed) return;

  if (!options.appendOnly && deletedKeys.length > 0) {
    await client.query(`DELETE FROM ${table} WHERE id = ANY($1::text[])`, [deletedKeys]);
  }

  for (const item of upserts) {
    const { cols, vals, conflictUpdate } = buildRow(item);
    const placeholders = cols.map((_, i) => (cols[i] === 'payload' || cols[i] === 'config' ? `$${i + 1}::jsonb` : `$${i + 1}`)).join(', ');
    await client.query(
      `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})
       ON CONFLICT (id) DO ${conflictUpdate}`,
      vals,
    );
  }
}

/**
 * Loads the full DatabaseState from normalized PostgreSQL tables on startup.
 * Returns null if the database is empty (no tenants yet), triggering initial seed.
 */
export async function loadStateFromRelationalTables(pool: Pool): Promise<DatabaseState | null> {
  const tenantRes = await pool.query<{
    id: string;
    name: string;
    slug: string;
    plan: string;
    status: string;
    created_at: Date;
  }>('SELECT id, name, slug, plan, status, created_at FROM tenants ORDER BY created_at ASC');

  if (tenantRes.rows.length === 0) {
    return null;
  }

  const [
    usersRes,
    storesRes,
    currenciesRes,
    categoriesRes,
    productsRes,
    warehousesRes,
    warehouseStocksRes,
    stockMovementsRes,
    suppliersRes,
    purchaseOrdersRes,
    customersRes,
    ordersRes,
    returnsRes,
    reviewsRes,
    discountsRes,
    giftCardsRes,
    subscriptionsRes,
    b2bCompaniesRes,
    b2bQuotesRes,
    supportTicketsRes,
    themeConfigsRes,
    cmsPagesRes,
    shippingZonesRes,
    taxRulesRes,
    paymentGatewaysRes,
    salesChannelsRes,
    connectorConfigsRes,
    marketplaceListingsRes,
    logisticsShipmentsRes,
    logisticsManifestsRes,
    codRemittancesRes,
    connectorSyncLogsRes,
    customDomainsRes,
    apiKeysRes,
    webhooksRes,
    automationRulesRes,
    automationLogsRes,
    posSessionsRes,
    posHeldCartsRes,
    posServiceOrdersRes,
    industryBlueprintsRes,
    storeIndustryConfigsRes,
    productCompatibilityRes,
    inventoryUnitsRes,
    wishlistsRes,
    backgroundJobsRes,
    auditLogsRes,
    featureFlagsRes,
  ] = await Promise.all([
    pool.query('SELECT * FROM merchant_users'),
    pool.query('SELECT * FROM stores'),
    pool.query('SELECT * FROM currencies'),
    pool.query('SELECT * FROM categories ORDER BY sort_order ASC'),
    pool.query('SELECT * FROM products'),
    pool.query('SELECT * FROM warehouses'),
    pool.query('SELECT warehouse_id, product_id, stock, reserved_stock, updated_at FROM warehouse_stocks'),
    pool.query('SELECT * FROM stock_movements ORDER BY created_at DESC LIMIT 2000'),
    pool.query('SELECT * FROM suppliers'),
    pool.query('SELECT * FROM purchase_orders ORDER BY created_at DESC'),
    pool.query('SELECT * FROM customers'),
    pool.query('SELECT * FROM orders ORDER BY created_at DESC'),
    pool.query('SELECT payload FROM returns_rma'),
    pool.query('SELECT id, store_id, tenant_id, product_id, customer_name, customer_email, rating, title, comment, verified_purchase, status, created_at FROM product_reviews'),
    pool.query('SELECT payload FROM discounts'),
    pool.query('SELECT payload FROM gift_cards'),
    pool.query('SELECT payload FROM subscriptions'),
    pool.query('SELECT payload FROM b2b_companies'),
    pool.query('SELECT payload FROM b2b_quotes'),
    pool.query('SELECT payload FROM support_tickets'),
    pool.query('SELECT config FROM theme_configs'),
    pool.query('SELECT payload FROM cms_pages'),
    pool.query('SELECT payload FROM shipping_zones'),
    pool.query('SELECT payload FROM tax_rules'),
    pool.query('SELECT payload FROM payment_gateways'),
    pool.query('SELECT payload FROM sales_channels'),
    pool.query('SELECT payload FROM connector_configs'),
    pool.query('SELECT payload FROM marketplace_listings'),
    pool.query('SELECT payload FROM logistics_shipments'),
    pool.query('SELECT payload FROM logistics_manifests'),
    pool.query('SELECT payload FROM cod_remittances'),
    pool.query('SELECT payload FROM connector_sync_logs ORDER BY created_at DESC LIMIT 400'),
    pool.query('SELECT payload FROM custom_domains'),
    pool.query('SELECT payload FROM api_keys'),
    pool.query('SELECT payload FROM webhooks'),
    pool.query('SELECT payload FROM automation_rules'),
    pool.query('SELECT payload FROM automation_logs ORDER BY created_at DESC LIMIT 1000'),
    pool.query('SELECT payload FROM pos_sessions'),
    pool.query('SELECT payload FROM pos_held_carts'),
    pool.query('SELECT payload FROM pos_service_orders'),
    pool.query('SELECT definition FROM industry_blueprints'),
    pool.query('SELECT config FROM store_industry_configs'),
    pool.query('SELECT * FROM product_compatibility'),
    pool.query('SELECT * FROM inventory_units'),
    pool.query('SELECT payload FROM wishlists'),
    pool.query('SELECT payload FROM background_jobs ORDER BY created_at DESC LIMIT 1500'),
    pool.query('SELECT payload FROM audit_logs ORDER BY created_at DESC LIMIT 1500'),
    pool.query('SELECT key, label, description, enabled FROM feature_flags'),
  ]);

  const toIso = (d: unknown): string => (d instanceof Date ? d.toISOString() : String(d ?? new Date().toISOString()));
  const extractPayload = <T>(res: { rows: Array<{ payload: T }> }): T[] => res.rows.map((r) => r.payload);

  return {
    tenants: tenantRes.rows.map((t) => ({
      id: t.id,
      name: t.name,
      slug: t.slug,
      plan: t.plan as DatabaseState['tenants'][number]['plan'],
      status: t.status as DatabaseState['tenants'][number]['status'],
      createdAt: toIso(t.created_at),
    })),
    users: usersRes.rows.map((u) => ({
      id: u.id,
      tenantId: u.tenant_id,
      email: u.email,
      name: u.name,
      passwordHash: u.password_hash,
      passwordSalt: u.password_salt,
      emailVerified: Boolean(u.email_verified),
      platformRole: u.platform_role,
      storeRoles: u.store_roles ?? {},
      createdAt: toIso(u.created_at),
    })),
    stores: storesRes.rows.map((s) => ({
      id: s.id,
      tenantId: s.tenant_id,
      name: s.name,
      slug: s.slug,
      tagline: s.tagline ?? '',
      logoText: s.logo_text ?? '',
      email: s.email,
      phone: s.phone ?? '',
      address: s.address ?? '',
      country: s.country ?? 'US',
      defaultCurrency: s.default_currency ?? 'USD',
      supportedCurrencies: s.supported_currencies ?? ['USD'],
      defaultLocale: s.default_locale ?? 'en-US',
      supportedLocales: s.supported_locales ?? ['en-US'],
      supportedCountries: s.supported_countries ?? ['IN', 'US', 'GB', 'AE', 'SG', 'CA', 'AU', 'DE', 'FR'],
      showRegionSelector: s.show_region_selector !== false,
      socialLogins: s.social_logins ?? {},
      timezone: s.timezone ?? 'UTC',
      customDomain: s.custom_domain ?? '',
      activeThemeId: s.active_theme_id ?? 'minimal-luxury',
      industryId: s.industry_id ?? 'general-retail',
      storeTypeMode: s.store_type_mode ?? 'preset',
      published: Boolean(s.published),
      seoTitle: s.seo_title ?? '',
      seoDescription: s.seo_description ?? '',
      taxInclusivePricing: Boolean(s.tax_inclusive_pricing),
      guestCheckoutEnabled: Boolean(s.guest_checkout_enabled),
      analyticsGaId: s.analytics_ga_id ?? '',
      metaPixelId: s.meta_pixel_id ?? '',
      createdAt: toIso(s.created_at),
    })),
    currencies: currenciesRes.rows.map((c) => ({
      code: c.code,
      symbol: c.symbol,
      name: c.name,
      rateFromBase: Number(c.rate_from_usd ?? 1),
      updatedAt: new Date().toISOString(),
      source: 'manual',
    })) as CurrencyRate[],
    categories: categoriesRes.rows.map((c) => ({
      id: c.id,
      storeId: c.store_id,
      tenantId: c.tenant_id,
      name: c.name,
      slug: c.slug,
      parentId: c.parent_id ?? null,
      description: c.description ?? '',
      sortOrder: Number(c.sort_order ?? 0),
    })),
    products: productsRes.rows.map((p) => ({
      id: p.id,
      storeId: p.store_id,
      tenantId: p.tenant_id,
      title: p.title,
      slug: p.slug,
      description: p.description ?? '',
      type: p.type ?? 'physical',
      status: p.status ?? 'active',
      featured: Boolean(p.featured),
      categoryId: p.category_id ?? '',
      tags: p.tags ?? [],
      sku: p.sku,
      barcode: p.barcode ?? '',
      price: Number(p.price ?? 0),
      compareAtPrice: p.compare_at_price !== null ? Number(p.compare_at_price) : undefined,
      costPrice: Number(p.cost_price ?? 0),
      stock: Number(p.stock ?? 0),
      reservedStock: Number(p.reserved_stock ?? 0),
      lowStockThreshold: Number(p.low_stock_threshold ?? 5),
      weightKg: Number(p.weight_kg ?? 0),
      dimensionsCm: p.dimensions_cm ?? '',
      images: p.images ?? [],
      variants: p.variants ?? [],
      attributes: p.attributes ?? {},
      customFields: p.custom_fields ?? {},
      volumeTiers: p.volume_tiers ?? [],
      bundleItems: p.bundle_items ?? [],
      translations: p.translations ?? {},
      seoTitle: p.seo_title ?? '',
      seoDescription: p.seo_description ?? '',
      taxable: Boolean(p.taxable),
      rating: (() => {
        const revs = reviewsRes.rows.filter((r) => r.product_id === p.id);
        return revs.length > 0 ? Math.round((revs.reduce((s, r) => s + Number(r.rating), 0) / revs.length) * 10) / 10 : 0;
      })(),
      reviewCount: reviewsRes.rows.filter((r) => r.product_id === p.id).length,
      createdAt: toIso(p.created_at),
      updatedAt: toIso(p.updated_at),
    })) as Product[],
    reviews: reviewsRes.rows.map((r) => ({
      id: r.id,
      storeId: r.store_id,
      productId: r.product_id,
      authorName: r.customer_name,
      rating: Number(r.rating),
      comment: r.comment ?? '',
      verifiedPurchase: Boolean(r.verified_purchase),
      createdAt: toIso(r.created_at),
    })),
    warehouses: warehousesRes.rows.map((w) => ({
      id: w.id,
      storeId: w.store_id,
      tenantId: w.tenant_id,
      name: w.name,
      code: w.code,
      address: w.address ?? '',
      isPosLocation: Boolean(w.is_pos_location),
      isDefault: Boolean(w.is_default),
    })),
    warehouseStocks: warehouseStocksRes.rows.map((ws) => ({
      warehouseId: ws.warehouse_id,
      productId: ws.product_id,
      onHand: Number(ws.stock ?? 0),
      reserved: Number(ws.reserved_stock ?? 0),
      incoming: 0,
    })) as WarehouseStock[],
    stockMovements: stockMovementsRes.rows.map((m) => ({
      id: m.id,
      storeId: m.store_id,
      tenantId: m.tenant_id,
      productId: m.product_id,
      warehouseId: m.warehouse_id,
      delta: Number(m.delta),
      reason: m.reason,
      referenceId: m.reference_id ?? '',
      actor: m.actor,
      createdAt: toIso(m.created_at),
    })),
    suppliers: suppliersRes.rows.map((sup) => ({
      id: sup.id,
      storeId: sup.store_id,
      tenantId: sup.tenant_id,
      name: sup.name,
      contactName: sup.contact_name ?? '',
      email: sup.email,
      leadTimeDays: Number(sup.lead_time_days ?? 7),
      currency: sup.currency ?? 'USD',
    })),
    purchaseOrders: purchaseOrdersRes.rows.map((po) => ({
      id: po.id,
      storeId: po.store_id,
      tenantId: po.tenant_id,
      poNumber: po.po_number,
      supplierId: po.supplier_id,
      warehouseId: po.warehouse_id,
      status: po.status,
      expectedDate: po.expected_date ?? '',
      items: po.items ?? [],
      totalCost: Number(po.total_cost ?? 0),
      createdAt: toIso(po.created_at),
    })),
    customers: customersRes.rows.map((c) => ({
      id: c.id,
      storeId: c.store_id,
      tenantId: c.tenant_id,
      email: c.email,
      name: c.name,
      phoneCountryCode: c.phone_country_code || undefined,
      phone: c.phone ?? '',
      group: c.customer_group ?? 'retail',
      tags: c.tags ?? [],
      notes: c.notes ?? '',
      storeCredit: Number(c.store_credit ?? 0),
      loyaltyPoints: Number(c.loyalty_points ?? 0),
      addresses: c.addresses ?? [],
      totalSpent: Number(c.total_spent ?? 0),
      orderCount: Number(c.order_count ?? 0),
      passwordHash: c.password_hash || undefined,
      passwordSalt: c.password_salt || undefined,
      authProvider: c.auth_provider || 'email',
      providerUserId: c.provider_user_id || undefined,
      createdAt: toIso(c.created_at),
    })) as Customer[],
    orders: ordersRes.rows.map((o) => ({
      id: o.id,
      storeId: o.store_id,
      tenantId: o.tenant_id,
      orderNumber: o.order_number,
      channel: o.channel ?? 'storefront',
      customerId: o.customer_id ?? '',
      customerName: o.customer_name,
      customerEmail: o.customer_email,
      currency: o.currency ?? 'USD',
      exchangeRateToBase: Number(o.exchange_rate_to_base ?? 1),
      status: o.status,
      paymentStatus: o.payment_status,
      fulfillmentStatus: o.fulfillment_status,
      paymentProvider: o.payment_provider ?? 'cod',
      items: o.items ?? [],
      subtotal: Number(o.subtotal ?? 0),
      discountTotal: Number(o.discount_total ?? 0),
      giftCardRedeemed: Number(o.gift_card_redeemed ?? 0),
      shippingTotal: Number(o.shipping_total ?? 0),
      taxTotal: Number(o.tax_total ?? 0),
      total: Number(o.total ?? 0),
      refundedTotal: Number(o.refunded_total ?? 0),
      shippingAddress: o.shipping_address ?? {},
      trackingNumber: o.tracking_number ?? undefined,
      carrier: o.carrier ?? undefined,
      history: o.history ?? [],
      createdAt: toIso(o.created_at),
      updatedAt: toIso(o.updated_at),
    })) as Order[],
    returns: extractPayload(returnsRes),
    discounts: extractPayload(discountsRes),
    giftCards: extractPayload(giftCardsRes),
    subscriptions: extractPayload(subscriptionsRes),
    b2bCompanies: extractPayload(b2bCompaniesRes),
    b2bQuotes: extractPayload(b2bQuotesRes),
    supportTickets: extractPayload(supportTicketsRes),
    themeConfigs: themeConfigsRes.rows.map((r) => r.config),
    cmsPages: extractPayload(cmsPagesRes),
    shippingZones: extractPayload(shippingZonesRes),
    taxRules: extractPayload(taxRulesRes),
    paymentGateways: extractPayload(paymentGatewaysRes),
    salesChannels: extractPayload(salesChannelsRes),
    connectorConfigs: extractPayload(connectorConfigsRes),
    marketplaceListings: extractPayload(marketplaceListingsRes),
    logisticsShipments: extractPayload(logisticsShipmentsRes),
    logisticsManifests: extractPayload(logisticsManifestsRes),
    codRemittances: extractPayload(codRemittancesRes),
    connectorSyncLogs: extractPayload(connectorSyncLogsRes),
    customDomains: extractPayload(customDomainsRes),
    apiKeys: extractPayload(apiKeysRes),
    webhooks: extractPayload(webhooksRes),
    automationRules: extractPayload(automationRulesRes),
    automationLogs: extractPayload(automationLogsRes),
    posSessions: extractPayload(posSessionsRes),
    posHeldCarts: extractPayload(posHeldCartsRes),
    posServiceOrders: extractPayload(posServiceOrdersRes),
    industryBlueprints: industryBlueprintsRes.rows.map((r) => r.definition),
    storeIndustryConfigs: storeIndustryConfigsRes.rows.map((r) => r.config),
    productCompatibility: productCompatibilityRes.rows.map((pc) => ({
      id: pc.id,
      storeId: pc.store_id,
      tenantId: pc.tenant_id,
      productId: pc.product_id,
      dimensionType: pc.dimension_type ?? 'vehicle',
      make: pc.make ?? '',
      model: pc.model ?? '',
      yearFrom: pc.year_from !== null && pc.year_from !== undefined ? Number(pc.year_from) : undefined,
      yearTo: pc.year_to !== null && pc.year_to !== undefined ? Number(pc.year_to) : undefined,
      trim: pc.trim ?? undefined,
      notes: pc.notes ?? undefined,
    })),
    inventoryUnits: inventoryUnitsRes.rows.map((iu) => ({
      id: iu.id,
      storeId: iu.store_id,
      tenantId: iu.tenant_id,
      productId: iu.product_id,
      variantId: iu.variant_id || undefined,
      warehouseId: iu.warehouse_id,
      serialOrVin: iu.serial_or_vin ?? '',
      batchOrIsbn: iu.batch_or_isbn || undefined,
      status: iu.status ?? 'available',
      expiryOrWarrantyEnd: iu.expiry_or_warranty_end || undefined,
      metadata: iu.metadata ?? {},
      createdAt: toIso(iu.created_at),
    })),
    wishlists: extractPayload(wishlistsRes),
    backgroundJobs: extractPayload(backgroundJobsRes),
    auditLogs: extractPayload(auditLogsRes),
    featureFlags: featureFlagsRes.rows.map((f) => ({
      key: f.key,
      label: f.label,
      description: f.description ?? '',
      enabled: Boolean(f.enabled),
    })) as FeatureFlag[],
  };
}

/**
 * Synchronizes only the changed collections/rows from prev -> next into the
 * normalized PostgreSQL relational tables inside an active transaction.
 * When prev is null (initial seed), performs a full relational upsert.
 */
export async function syncStateDiffToRelationalTables(
  client: PoolClient,
  prev: DatabaseState | null,
  next: DatabaseState,
): Promise<void> {
  const storeTenantMap = new Map<string, string>();
  for (const s of next.stores) storeTenantMap.set(s.id, s.tenantId);

  const warehouseMap = new Map<string, { storeId: string; tenantId: string }>();
  for (const w of next.warehouses) warehouseMap.set(w.id, { storeId: w.storeId, tenantId: w.tenantId });

  const validTenantIds = new Set(next.tenants.map((t) => t.id));
  const validStoreIds = new Set(next.stores.map((s) => s.id));
  const validCategoryIds = new Set(next.categories.map((c) => c.id));
  const validProductIds = new Set(next.products.map((p) => p.id));
  const validWarehouseIds = new Set(next.warehouses.map((w) => w.id));
  const validSupplierIds = new Set(next.suppliers.map((sup) => sup.id));
  const validCustomerIds = new Set(next.customers.map((c) => c.id));
  const validOrderIds = new Set(next.orders.map((o) => o.id));

  // 1. Global tables: tenants, merchant_users, currencies, feature_flags
  const tenantDiff = diffByKey(prev?.tenants, next.tenants, (t) => t.id);
  for (const t of tenantDiff.upserts) {
    await client.query(
      `INSERT INTO tenants (id, name, slug, plan, status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, slug = EXCLUDED.slug, plan = EXCLUDED.plan, status = EXCLUDED.status`,
      [t.id, t.name, t.slug, t.plan, t.status, t.createdAt || new Date().toISOString()],
    );
  }

  const userDiff = diffByKey(prev?.users, next.users, (u) => u.id);
  if (userDiff.deletedKeys.length > 0) {
    await client.query('DELETE FROM merchant_users WHERE id = ANY($1::text[])', [userDiff.deletedKeys]);
  }
  for (const u of userDiff.upserts) {
    if (!validTenantIds.has(u.tenantId)) continue;
    await client.query(
      `INSERT INTO merchant_users (
         id, tenant_id, email, name, password_hash, password_salt,
         email_verified, platform_role, store_roles, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
       ON CONFLICT (id) DO UPDATE SET
         tenant_id = EXCLUDED.tenant_id, email = EXCLUDED.email, name = EXCLUDED.name,
         password_hash = EXCLUDED.password_hash, password_salt = EXCLUDED.password_salt,
         email_verified = EXCLUDED.email_verified, platform_role = EXCLUDED.platform_role,
         store_roles = EXCLUDED.store_roles`,
      [
        u.id, u.tenantId, u.email, u.name, u.passwordHash, u.passwordSalt,
        Boolean(u.emailVerified), u.platformRole, JSON.stringify(u.storeRoles ?? {}),
        u.createdAt || new Date().toISOString(),
      ],
    );
  }

  const currDiff = diffByKey(prev?.currencies, next.currencies, (c) => c.code);
  if (currDiff.deletedKeys.length > 0) {
    await client.query('DELETE FROM currencies WHERE code = ANY($1::text[])', [currDiff.deletedKeys]);
  }
  for (const c of currDiff.upserts) {
    await client.query(
      `INSERT INTO currencies (code, symbol, name, rate_from_usd, decimals)
       VALUES ($1, $2, $3, $4, 2)
       ON CONFLICT (code) DO UPDATE SET symbol = EXCLUDED.symbol, name = EXCLUDED.name, rate_from_usd = EXCLUDED.rate_from_usd`,
      [c.code, c.symbol, c.name, c.rateFromBase ?? 1],
    );
  }

  const ffDiff = diffByKey(prev?.featureFlags, next.featureFlags, (f) => f.key);
  if (ffDiff.deletedKeys.length > 0) {
    await client.query('DELETE FROM feature_flags WHERE key = ANY($1::text[])', [ffDiff.deletedKeys]);
  }
  for (const f of ffDiff.upserts) {
    await client.query(
      `INSERT INTO feature_flags (key, label, description, enabled)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (key) DO UPDATE SET label = EXCLUDED.label, description = EXCLUDED.description, enabled = EXCLUDED.enabled`,
      [f.key, f.label, f.description ?? '', Boolean(f.enabled)],
    );
  }

  // Helper to set RLS context once per tenant only when needed
  let activeTenantRls: string | null = null;
  const ensureTenantRls = async (tenantId: string) => {
    if (activeTenantRls !== tenantId) {
      await client.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [tenantId]);
      activeTenantRls = tenantId;
    }
  };

  // Compute core diffs upfront so deletions can run in reverse FK order BEFORE upserts
  // (prevents transient UNIQUE(store_id, slug) / UNIQUE(store_id, sku) collisions on replace)
  const storeDiff = diffByKey(prev?.stores, next.stores, (s) => s.id);
  const catDiff = diffByKey(prev?.categories, next.categories, (c) => c.id);
  const prodDiff = diffByKey(prev?.products, next.products, (p) => p.id);
  const whDiff = diffByKey(prev?.warehouses, next.warehouses, (w) => w.id);
  const supDiff = diffByKey(prev?.suppliers, next.suppliers, (s) => s.id);
  const custDiff = diffByKey(prev?.customers, next.customers, (c) => c.id);
  const orderDiff = diffByKey(prev?.orders, next.orders, (o) => o.id);
  const poDiff = diffByKey(prev?.purchaseOrders, next.purchaseOrders, (po) => po.id);

  const deleteWithRls = async <T extends { id: string; tenantId: string }>(
    table: string,
    deletedIds: string[],
    prevArr: readonly T[] | undefined,
  ) => {
    for (const id of deletedIds) {
      const old = (prevArr ?? []).find((x) => x.id === id);
      if (old) await ensureTenantRls(old.tenantId);
      await client.query(`DELETE FROM ${table} WHERE id = $1`, [id]);
    }
  };

  await deleteWithRls('purchase_orders', poDiff.deletedKeys, prev?.purchaseOrders);
  await deleteWithRls('orders', orderDiff.deletedKeys, prev?.orders);
  await deleteWithRls('customers', custDiff.deletedKeys, prev?.customers);
  await deleteWithRls('suppliers', supDiff.deletedKeys, prev?.suppliers);
  await deleteWithRls('warehouses', whDiff.deletedKeys, prev?.warehouses);
  await deleteWithRls('products', prodDiff.deletedKeys, prev?.products);
  await deleteWithRls('categories', catDiff.deletedKeys, prev?.categories);
  await deleteWithRls('stores', storeDiff.deletedKeys, prev?.stores);

  // 2. Stores
  for (const s of storeDiff.upserts) {
    if (!validTenantIds.has(s.tenantId)) continue;
    await ensureTenantRls(s.tenantId);
    await client.query(
      `INSERT INTO stores (
         id, tenant_id, name, slug, tagline, logo_text, email, phone, address,
         country, default_currency, supported_currencies, default_locale, supported_locales,
         supported_countries, show_region_selector, social_logins,
         timezone, custom_domain, active_theme_id, industry_id, store_type_mode, published, seo_title, seo_description,
         tax_inclusive_pricing, guest_checkout_enabled, analytics_ga_id, meta_pixel_id, created_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14::jsonb,$15::jsonb,$16,$17::jsonb,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name, slug = EXCLUDED.slug, tagline = EXCLUDED.tagline,
         logo_text = EXCLUDED.logo_text, email = EXCLUDED.email, phone = EXCLUDED.phone,
         address = EXCLUDED.address, country = EXCLUDED.country, default_currency = EXCLUDED.default_currency,
         supported_currencies = EXCLUDED.supported_currencies, default_locale = EXCLUDED.default_locale,
         supported_locales = EXCLUDED.supported_locales, supported_countries = EXCLUDED.supported_countries,
         show_region_selector = EXCLUDED.show_region_selector, social_logins = EXCLUDED.social_logins, timezone = EXCLUDED.timezone,
         custom_domain = EXCLUDED.custom_domain, active_theme_id = EXCLUDED.active_theme_id,
         industry_id = EXCLUDED.industry_id, store_type_mode = EXCLUDED.store_type_mode,
         published = EXCLUDED.published, seo_title = EXCLUDED.seo_title, seo_description = EXCLUDED.seo_description,
         tax_inclusive_pricing = EXCLUDED.tax_inclusive_pricing, guest_checkout_enabled = EXCLUDED.guest_checkout_enabled,
         analytics_ga_id = EXCLUDED.analytics_ga_id, meta_pixel_id = EXCLUDED.meta_pixel_id`,
      [
        s.id, s.tenantId, s.name, s.slug, s.tagline ?? '', s.logoText ?? '', s.email, s.phone ?? '', s.address ?? '',
        s.country ?? 'US', s.defaultCurrency ?? 'USD', JSON.stringify(s.supportedCurrencies ?? ['USD']),
        s.defaultLocale ?? 'en-US', JSON.stringify(s.supportedLocales ?? ['en-US']),
        JSON.stringify(s.supportedCountries ?? ['IN', 'US', 'GB', 'AE', 'SG', 'CA', 'AU', 'DE', 'FR']),
        s.showRegionSelector !== false,
        JSON.stringify(s.socialLogins ?? {}),
        s.timezone ?? 'UTC',
        s.customDomain ?? '', s.activeThemeId ?? 'minimal-luxury',
        s.industryId ?? 'general-retail', s.storeTypeMode ?? 'preset',
        Boolean(s.published),
        s.seoTitle ?? '', s.seoDescription ?? '', Boolean(s.taxInclusivePricing), Boolean(s.guestCheckoutEnabled),
        s.analyticsGaId ?? '', s.metaPixelId ?? '', s.createdAt || new Date().toISOString(),
      ],
    );
  }

  // 3. Categories
  for (const c of catDiff.upserts) {
    if (!validStoreIds.has(c.storeId)) continue;
    await ensureTenantRls(c.tenantId);
    await client.query(
      `INSERT INTO categories (id, store_id, tenant_id, name, slug, parent_id, description, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name, slug = EXCLUDED.slug, parent_id = EXCLUDED.parent_id,
         description = EXCLUDED.description, sort_order = EXCLUDED.sort_order`,
      [
        c.id, c.storeId, c.tenantId, c.name, c.slug,
        c.parentId && validCategoryIds.has(c.parentId) ? c.parentId : null,
        c.description ?? '', c.sortOrder ?? 0,
      ],
    );
  }

  // 4. Products + normalized product_variants & product_images
  for (const p of prodDiff.upserts) {
    if (!validStoreIds.has(p.storeId)) continue;
    await ensureTenantRls(p.tenantId);
    await client.query(
      `INSERT INTO products (
         id, store_id, tenant_id, title, slug, description, type, status, featured,
         category_id, tags, sku, barcode, price, compare_at_price, cost_price,
         stock, reserved_stock, low_stock_threshold, weight_kg, dimensions_cm,
         images, variants, attributes, custom_fields, volume_tiers, bundle_items,
         translations, seo_title, seo_description, taxable, created_at, updated_at
       ) VALUES (
         $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,
         $22::jsonb,$23::jsonb,$24::jsonb,$25::jsonb,$26::jsonb,$27::jsonb,$28::jsonb,$29,$30,$31,$32,$33
       )
       ON CONFLICT (id) DO UPDATE SET
         title = EXCLUDED.title, slug = EXCLUDED.slug, description = EXCLUDED.description,
         type = EXCLUDED.type, status = EXCLUDED.status, featured = EXCLUDED.featured,
         category_id = EXCLUDED.category_id, tags = EXCLUDED.tags, sku = EXCLUDED.sku,
         barcode = EXCLUDED.barcode, price = EXCLUDED.price, compare_at_price = EXCLUDED.compare_at_price,
         cost_price = EXCLUDED.cost_price, stock = EXCLUDED.stock, reserved_stock = EXCLUDED.reserved_stock,
         low_stock_threshold = EXCLUDED.low_stock_threshold, weight_kg = EXCLUDED.weight_kg,
         dimensions_cm = EXCLUDED.dimensions_cm, images = EXCLUDED.images, variants = EXCLUDED.variants,
         attributes = EXCLUDED.attributes, custom_fields = EXCLUDED.custom_fields,
         volume_tiers = EXCLUDED.volume_tiers, bundle_items = EXCLUDED.bundle_items,
         translations = EXCLUDED.translations, seo_title = EXCLUDED.seo_title,
         seo_description = EXCLUDED.seo_description, taxable = EXCLUDED.taxable, updated_at = EXCLUDED.updated_at`,
      [
        p.id, p.storeId, p.tenantId, p.title, p.slug, p.description ?? '', p.type ?? 'physical',
        p.status ?? 'active', Boolean(p.featured),
        p.categoryId && validCategoryIds.has(p.categoryId) ? p.categoryId : null,
        JSON.stringify(p.tags ?? []), p.sku, p.barcode ?? '', p.price ?? 0, p.compareAtPrice ?? null,
        p.costPrice ?? 0, Math.max(0, Math.floor(p.stock ?? 0)), Math.max(0, Math.floor(p.reservedStock ?? 0)),
        p.lowStockThreshold ?? 5, p.weightKg ?? 0, p.dimensionsCm ?? '',
        JSON.stringify(p.images ?? []), JSON.stringify(p.variants ?? []), JSON.stringify(p.attributes ?? {}),
        JSON.stringify(p.customFields ?? {}), JSON.stringify(p.volumeTiers ?? []), JSON.stringify(p.bundleItems ?? []),
        JSON.stringify(p.translations ?? {}), p.seoTitle ?? '', p.seoDescription ?? '', p.taxable ?? true,
        p.createdAt || new Date().toISOString(), p.updatedAt || p.createdAt || new Date().toISOString(),
      ],
    );

    // Sync normalized product_variants
    const variantIds = (p.variants ?? []).map((v) => v.id);
    await client.query('DELETE FROM product_variants WHERE product_id = $1 AND NOT (id = ANY($2::text[]))', [p.id, variantIds]);
    for (let idx = 0; idx < (p.variants ?? []).length; idx++) {
      const v = p.variants[idx];
      await client.query(
        `INSERT INTO product_variants (id, store_id, tenant_id, product_id, sku, barcode, title, price, compare_at_price, cost_price, stock, reserved_stock, options, position, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,NOW())
         ON CONFLICT (id) DO UPDATE SET
           sku = EXCLUDED.sku, title = EXCLUDED.title, price = EXCLUDED.price, stock = EXCLUDED.stock,
           reserved_stock = EXCLUDED.reserved_stock, options = EXCLUDED.options, position = EXCLUDED.position, updated_at = NOW()`,
        [
          v.id, p.storeId, p.tenantId, p.id, v.sku, v.barcode ?? '', v.title ?? '',
          v.price ?? p.price ?? 0, v.compareAtPrice ?? null, v.costPrice ?? p.costPrice ?? 0,
          Math.max(0, Math.floor(v.stock ?? 0)), 0,
          JSON.stringify(v.options ?? {}), idx,
        ],
      );
    }

    // Sync normalized product_images
    await client.query('DELETE FROM product_images WHERE product_id = $1', [p.id]);
    for (let idx = 0; idx < (p.images ?? []).length; idx++) {
      await client.query(
        `INSERT INTO product_images (id, store_id, tenant_id, product_id, url, alt_text, position)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [`${p.id}_img_${idx}`, p.storeId, p.tenantId, p.id, p.images[idx], p.title, idx],
      );
    }
  }

  // 5. Warehouses & Suppliers
  for (const w of whDiff.upserts) {
    if (!validStoreIds.has(w.storeId)) continue;
    await ensureTenantRls(w.tenantId);
    await client.query(
      `INSERT INTO warehouses (id, store_id, tenant_id, name, code, address, is_pos_location, is_default)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name, code = EXCLUDED.code, address = EXCLUDED.address,
         is_pos_location = EXCLUDED.is_pos_location, is_default = EXCLUDED.is_default`,
      [w.id, w.storeId, w.tenantId, w.name, w.code, w.address ?? '', Boolean(w.isPosLocation), Boolean(w.isDefault)],
    );
  }

  for (const sup of supDiff.upserts) {
    if (!validStoreIds.has(sup.storeId)) continue;
    await ensureTenantRls(sup.tenantId);
    await client.query(
      `INSERT INTO suppliers (id, store_id, tenant_id, name, contact_name, email, lead_time_days, currency)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name, contact_name = EXCLUDED.contact_name, email = EXCLUDED.email,
         lead_time_days = EXCLUDED.lead_time_days, currency = EXCLUDED.currency`,
      [sup.id, sup.storeId, sup.tenantId, sup.name, sup.contactName ?? '', sup.email, sup.leadTimeDays ?? 7, sup.currency ?? 'USD'],
    );
  }

  // 6. Customers + normalized customer_addresses
  for (const c of custDiff.upserts) {
    if (!validStoreIds.has(c.storeId)) continue;
    await ensureTenantRls(c.tenantId);
    await client.query(
      `INSERT INTO customers (
         id, store_id, tenant_id, email, name, phone_country_code, phone, customer_group,
         tags, notes, store_credit, loyalty_points, addresses, total_spent, order_count,
         password_hash, password_salt, auth_provider, provider_user_id, created_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13::jsonb,$14,$15,$16,$17,$18,$19,$20)
       ON CONFLICT (id) DO UPDATE SET
         email = EXCLUDED.email, name = EXCLUDED.name,
         phone_country_code = EXCLUDED.phone_country_code, phone = EXCLUDED.phone,
         customer_group = EXCLUDED.customer_group, tags = EXCLUDED.tags, notes = EXCLUDED.notes,
         store_credit = EXCLUDED.store_credit, loyalty_points = EXCLUDED.loyalty_points,
         addresses = EXCLUDED.addresses, total_spent = EXCLUDED.total_spent, order_count = EXCLUDED.order_count,
         password_hash = EXCLUDED.password_hash, password_salt = EXCLUDED.password_salt,
         auth_provider = EXCLUDED.auth_provider, provider_user_id = EXCLUDED.provider_user_id`,
      [
        c.id, c.storeId, c.tenantId, c.email, c.name, c.phoneCountryCode ?? '', c.phone ?? '', c.group ?? 'retail',
        JSON.stringify(c.tags ?? []), c.notes ?? '', c.storeCredit ?? 0, c.loyaltyPoints ?? 0,
        JSON.stringify(c.addresses ?? []), c.totalSpent ?? 0, c.orderCount ?? 0,
        c.passwordHash ?? '', c.passwordSalt ?? '',
        c.authProvider ?? 'email', c.providerUserId ?? '',
        c.createdAt || new Date().toISOString(),
      ],
    );
  }

  // 7. Orders + normalized order_items & order_events
  for (const o of orderDiff.upserts) {
    if (!validStoreIds.has(o.storeId)) continue;
    await ensureTenantRls(o.tenantId);
    await client.query(
      `INSERT INTO orders (
         id, store_id, tenant_id, order_number, channel, customer_id, customer_name, customer_email,
         currency, exchange_rate_to_base, status, payment_status, fulfillment_status, payment_provider,
         items, subtotal, discount_total, gift_card_redeemed, shipping_total, tax_total, total,
         refunded_total, shipping_address, tracking_number, carrier, history, created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16,$17,$18,$19,$20,$21,$22,$23::jsonb,$24,$25,$26::jsonb,$27,$28)
       ON CONFLICT (id) DO UPDATE SET
         status = EXCLUDED.status, payment_status = EXCLUDED.payment_status,
         fulfillment_status = EXCLUDED.fulfillment_status, payment_provider = EXCLUDED.payment_provider,
         items = EXCLUDED.items, subtotal = EXCLUDED.subtotal, discount_total = EXCLUDED.discount_total,
         gift_card_redeemed = EXCLUDED.gift_card_redeemed, shipping_total = EXCLUDED.shipping_total,
         tax_total = EXCLUDED.tax_total, total = EXCLUDED.total, refunded_total = EXCLUDED.refunded_total,
         shipping_address = EXCLUDED.shipping_address, tracking_number = EXCLUDED.tracking_number,
         carrier = EXCLUDED.carrier, history = EXCLUDED.history, updated_at = EXCLUDED.updated_at`,
      [
        o.id, o.storeId, o.tenantId, o.orderNumber, o.channel ?? 'storefront',
        o.customerId && validCustomerIds.has(o.customerId) ? o.customerId : null,
        o.customerName, o.customerEmail, o.currency ?? 'USD', o.exchangeRateToBase ?? 1,
        o.status ?? 'pending', o.paymentStatus ?? 'unpaid', o.fulfillmentStatus ?? 'unfulfilled',
        o.paymentProvider ?? 'cod', JSON.stringify(o.items ?? []), o.subtotal ?? 0, o.discountTotal ?? 0,
        o.giftCardRedeemed ?? 0, o.shippingTotal ?? 0, o.taxTotal ?? 0, o.total ?? 0, o.refundedTotal ?? 0,
        JSON.stringify(o.shippingAddress ?? {}), o.trackingNumber ?? null, o.carrier ?? null,
        JSON.stringify(o.history ?? []), o.createdAt || new Date().toISOString(),
        o.updatedAt || o.createdAt || new Date().toISOString(),
      ],
    );

    await client.query('DELETE FROM order_items WHERE order_id = $1', [o.id]);
    for (let idx = 0; idx < (o.items ?? []).length; idx++) {
      const it = o.items[idx];
      await client.query(
        `INSERT INTO order_items (id, store_id, tenant_id, order_id, product_id, variant_id, sku, title, quantity, unit_price, total_price, options)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb)`,
        [
          `${o.id}_item_${idx}`, o.storeId, o.tenantId, o.id,
          it.productId && validProductIds.has(it.productId) ? it.productId : null,
          it.variantId ?? '', it.sku ?? '', it.title, Math.max(1, it.quantity),
          it.unitPrice ?? 0, (it.unitPrice ?? 0) * Math.max(1, it.quantity),
          JSON.stringify(it.selectedOptions ?? {}),
        ],
      );
    }

    for (let idx = 0; idx < (o.history ?? []).length; idx++) {
      const ev = o.history[idx];
      await client.query(
        `INSERT INTO order_events (id, store_id, tenant_id, order_id, event_type, actor, message, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO NOTHING`,
        [`${o.id}_ev_${idx}`, o.storeId, o.tenantId, o.id, ev.event ?? 'event', ev.actor ?? 'system', ev.note ?? '', ev.at || o.createdAt || new Date().toISOString()],
      );
    }
  }

  // 8. Purchase Orders & Stock Movements (append-only for stock_movements)
  for (const po of poDiff.upserts) {
    if (!validStoreIds.has(po.storeId) || !validSupplierIds.has(po.supplierId) || !validWarehouseIds.has(po.warehouseId)) continue;
    await ensureTenantRls(po.tenantId);
    await client.query(
      `INSERT INTO purchase_orders (id, store_id, tenant_id, po_number, supplier_id, warehouse_id, status, expected_date, items, total_cost, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11)
       ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, expected_date = EXCLUDED.expected_date, items = EXCLUDED.items, total_cost = EXCLUDED.total_cost`,
      [po.id, po.storeId, po.tenantId, po.poNumber, po.supplierId, po.warehouseId, po.status ?? 'draft', po.expectedDate ?? '', JSON.stringify(po.items ?? []), po.totalCost ?? 0, po.createdAt || new Date().toISOString()],
    );
  }

  const smDiff = diffByKey(prev?.stockMovements, next.stockMovements, (m) => m.id);
  for (const m of smDiff.upserts) {
    if (!validStoreIds.has(m.storeId) || !validProductIds.has(m.productId) || !validWarehouseIds.has(m.warehouseId)) continue;
    await ensureTenantRls(m.tenantId);
    await client.query(
      `INSERT INTO stock_movements (id, store_id, tenant_id, product_id, warehouse_id, delta, reason, reference_id, actor, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (id) DO NOTHING`,
      [m.id, m.storeId, m.tenantId, m.productId, m.warehouseId, m.delta, m.reason, m.referenceId ?? '', m.actor, m.createdAt || new Date().toISOString()],
    );
  }

  // 9. Warehouse Stocks
  const wsDiff = diffByKey(prev?.warehouseStocks, next.warehouseStocks, (ws) => `${ws.warehouseId}::${ws.productId}`);
  if (wsDiff.deletedKeys.length > 0) {
    await client.query('DELETE FROM warehouse_stocks WHERE id = ANY($1::text[])', [wsDiff.deletedKeys]);
  }
  for (const ws of wsDiff.upserts) {
    const wh = warehouseMap.get(ws.warehouseId);
    if (!wh || !validProductIds.has(ws.productId)) continue;
    await ensureTenantRls(wh.tenantId);
    await client.query(
      `INSERT INTO warehouse_stocks (id, store_id, tenant_id, warehouse_id, product_id, variant_id, stock, reserved_stock, updated_at)
       VALUES ($1,$2,$3,$4,$5,'',$6,$7,NOW())
       ON CONFLICT (id) DO UPDATE SET stock = EXCLUDED.stock, reserved_stock = EXCLUDED.reserved_stock, updated_at = NOW()`,
      [`${ws.warehouseId}::${ws.productId}`, wh.storeId, wh.tenantId, ws.warehouseId, ws.productId, Math.max(0, ws.onHand), Math.max(0, ws.reserved)],
    );
  }

  // 10. Product Reviews
  const revDiff = diffByKey(prev?.reviews, next.reviews, (r) => r.id);
  if (revDiff.deletedKeys.length > 0) {
    await client.query('DELETE FROM product_reviews WHERE id = ANY($1::text[])', [revDiff.deletedKeys]);
  }
  for (const r of revDiff.upserts) {
    const tid = storeTenantMap.get(r.storeId);
    if (!tid || !validProductIds.has(r.productId)) continue;
    await ensureTenantRls(tid);
    await client.query(
      `INSERT INTO product_reviews (id, store_id, tenant_id, product_id, customer_name, customer_email, rating, title, comment, verified_purchase, status, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, rating = EXCLUDED.rating, title = EXCLUDED.title, comment = EXCLUDED.comment`,
      [r.id, r.storeId, tid, r.productId, r.authorName, '', r.rating, '', r.comment ?? '', Boolean(r.verifiedPurchase), 'approved', r.createdAt || new Date().toISOString()],
    );
  }

  // 11. Auxiliary & Storefront UI State Tables (delta-synced via generic helper)
  const syncStoreScoped = async <T extends { id: string; storeId: string; tenantId?: string }>(
    table: string,
    prevArr: readonly T[] | undefined,
    nextArr: readonly T[] | undefined,
    extraCols: (item: T, tid: string) => { cols: string[]; vals: unknown[]; conflictUpdate: string },
    opts: { appendOnly?: boolean } = {},
  ) => {
    const filteredNext = (nextArr ?? []).filter((x) => storeTenantMap.has(x.storeId));
    await syncPayloadTable(
      client,
      table,
      prevArr,
      filteredNext,
      (item) => {
        const tid = item.tenantId || storeTenantMap.get(item.storeId)!;
        return extraCols(item, tid);
      },
      opts,
    );
  };

  // Set RLS per item inside loops for safety: disable RLS bypass? No, FORCE RLS is active, so ensureTenantRls before each table group!
  // For multi-tenant batches, we set tenant_id per item in a small wrapper:
  const runPerItem = async <T extends { id: string; storeId: string; tenantId?: string }>(
    table: string,
    prevArr: readonly T[] | undefined,
    nextArr: readonly T[] | undefined,
    build: (item: T, tid: string) => { cols: string[]; vals: unknown[]; conflictUpdate: string },
    opts: { appendOnly?: boolean } = {},
  ) => {
    const filtered = (nextArr ?? []).filter((x) => storeTenantMap.has(x.storeId));
    const { upserts, deletedKeys, changed } = diffByKey(prevArr, filtered, (x) => x.id);
    if (!changed) return;
    if (!opts.appendOnly && deletedKeys.length > 0) {
      for (const id of deletedKeys) {
        const old = (prevArr ?? []).find((x) => x.id === id);
        const tid = old?.tenantId || (old ? storeTenantMap.get(old.storeId) : undefined);
        if (tid) await ensureTenantRls(tid);
        await client.query(`DELETE FROM ${table} WHERE id = $1`, [id]);
      }
    }
    for (const item of upserts) {
      const tid = item.tenantId || storeTenantMap.get(item.storeId)!;
      await ensureTenantRls(tid);
      const { cols, vals, conflictUpdate } = build(item, tid);
      const placeholders = cols
        .map((c, i) =>
          c === 'payload' || c === 'config' || c === 'blocks' || c === 'items' || c === 'placements' || c === 'layout_settings' || c === 'metadata'
            ? `$${i + 1}::jsonb`
            : `$${i + 1}`,
        )
        .join(', ');
      await client.query(
        `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders}) ON CONFLICT (id) DO ${conflictUpdate}`,
        vals,
      );
    }
  };
  void syncStoreScoped;

  await runPerItem('theme_configs', prev?.themeConfigs, next.themeConfigs, (t, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'theme_id', 'ui_library', 'config', 'updated_at'],
    vals: [t.id, t.storeId, tid, t.themeId, t.uiLibrary ?? 'shadcn', JSON.stringify(t), new Date().toISOString()],
    conflictUpdate: 'UPDATE SET theme_id = EXCLUDED.theme_id, ui_library = EXCLUDED.ui_library, config = EXCLUDED.config, version = theme_configs.version + 1, updated_at = NOW()',
  }));

  await runPerItem('cms_pages', prev?.cmsPages, next.cmsPages, (p, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'slug', 'title', 'content', 'blocks', 'placements', 'layout_settings', 'status', 'payload', 'updated_at'],
    vals: [
      p.id, p.storeId, tid, p.slug, p.title, p.content ?? '',
      JSON.stringify(p.blocks ?? []), JSON.stringify(p.placements ?? []), JSON.stringify(p.layoutSettings ?? {}),
      p.status ?? 'published', JSON.stringify(p), p.updatedAt || new Date().toISOString(),
    ],
    conflictUpdate: 'UPDATE SET slug = EXCLUDED.slug, title = EXCLUDED.title, content = EXCLUDED.content, blocks = EXCLUDED.blocks, placements = EXCLUDED.placements, layout_settings = EXCLUDED.layout_settings, status = EXCLUDED.status, payload = EXCLUDED.payload, updated_at = EXCLUDED.updated_at',
  }));

  await runPerItem('custom_domains', prev?.customDomains, next.customDomains, (d, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'hostname', 'domain_type', 'verification_status', 'redirect_mode', 'payload', 'updated_at'],
    vals: [d.id, d.storeId, tid, d.hostname, d.domainType ?? 'subdomain', d.verificationStatus ?? 'pending', d.redirectMode ?? 'none', JSON.stringify(d), new Date().toISOString()],
    conflictUpdate: 'UPDATE SET hostname = EXCLUDED.hostname, domain_type = EXCLUDED.domain_type, verification_status = EXCLUDED.verification_status, redirect_mode = EXCLUDED.redirect_mode, payload = EXCLUDED.payload, updated_at = NOW()',
  }));

  await runPerItem('wishlists', prev?.wishlists, next.wishlists, (w, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'customer_email', 'payload', 'created_at'],
    vals: [w.id, w.storeId, tid, w.customerEmail ?? '', JSON.stringify(w), new Date().toISOString()],
    conflictUpdate: 'UPDATE SET customer_email = EXCLUDED.customer_email, payload = EXCLUDED.payload',
  }));

  await runPerItem('returns_rma', prev?.returns, (next.returns ?? []).filter((r) => validOrderIds.has(r.orderId)), (r, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'order_id', 'rma_number', 'status', 'reason', 'refund_amount', 'payload', 'updated_at'],
    vals: [r.id, r.storeId, tid, r.orderId, r.id, r.status ?? 'requested', r.reason ?? '', r.refundAmount ?? 0, JSON.stringify(r), new Date().toISOString()],
    conflictUpdate: 'UPDATE SET status = EXCLUDED.status, reason = EXCLUDED.reason, refund_amount = EXCLUDED.refund_amount, payload = EXCLUDED.payload, updated_at = NOW()',
  }));

  await runPerItem('discounts', prev?.discounts, next.discounts, (d, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'code', 'type', 'value', 'active', 'payload'],
    vals: [d.id, d.storeId, tid, d.code, d.type ?? 'percentage', d.value ?? 0, Boolean(d.active), JSON.stringify(d)],
    conflictUpdate: 'UPDATE SET code = EXCLUDED.code, type = EXCLUDED.type, value = EXCLUDED.value, active = EXCLUDED.active, payload = EXCLUDED.payload',
  }));

  await runPerItem('gift_cards', prev?.giftCards, next.giftCards, (g, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'code', 'balance', 'active', 'payload'],
    vals: [g.id, g.storeId, tid, g.code, g.currentBalance ?? 0, g.active !== false, JSON.stringify(g)],
    conflictUpdate: 'UPDATE SET balance = EXCLUDED.balance, active = EXCLUDED.active, payload = EXCLUDED.payload',
  }));

  await runPerItem('subscriptions', prev?.subscriptions, next.subscriptions, (s, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'customer_id', 'status', 'payload'],
    vals: [s.id, s.storeId, tid, s.customerId ?? null, s.status ?? 'active', JSON.stringify(s)],
    conflictUpdate: 'UPDATE SET status = EXCLUDED.status, payload = EXCLUDED.payload',
  }));

  await runPerItem('b2b_companies', prev?.b2bCompanies, next.b2bCompanies, (b, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'name', 'status', 'payload'],
    vals: [b.id, b.storeId, tid, b.name, 'active', JSON.stringify(b)],
    conflictUpdate: 'UPDATE SET name = EXCLUDED.name, status = EXCLUDED.status, payload = EXCLUDED.payload',
  }));

  await runPerItem('b2b_quotes', prev?.b2bQuotes, next.b2bQuotes, (q, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'company_id', 'status', 'payload'],
    vals: [q.id, q.storeId, tid, q.companyId ?? null, q.status ?? 'pending', JSON.stringify(q)],
    conflictUpdate: 'UPDATE SET status = EXCLUDED.status, payload = EXCLUDED.payload',
  }));

  await runPerItem('support_tickets', prev?.supportTickets, next.supportTickets, (t, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'customer_id', 'status', 'priority', 'payload', 'updated_at'],
    vals: [t.id, t.storeId, tid, null, t.status ?? 'open', 'normal', JSON.stringify(t), new Date().toISOString()],
    conflictUpdate: 'UPDATE SET status = EXCLUDED.status, priority = EXCLUDED.priority, payload = EXCLUDED.payload, updated_at = NOW()',
  }));

  await runPerItem('shipping_zones', prev?.shippingZones, next.shippingZones, (z, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'name', 'payload'],
    vals: [z.id, z.storeId, tid, z.name, JSON.stringify(z)],
    conflictUpdate: 'UPDATE SET name = EXCLUDED.name, payload = EXCLUDED.payload',
  }));

  await runPerItem('tax_rules', prev?.taxRules, next.taxRules, (t, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'name', 'country', 'rate_percent', 'payload'],
    vals: [t.id, t.storeId, tid, t.name, t.country ?? '', t.ratePercent ?? 0, JSON.stringify(t)],
    conflictUpdate: 'UPDATE SET name = EXCLUDED.name, country = EXCLUDED.country, rate_percent = EXCLUDED.rate_percent, payload = EXCLUDED.payload',
  }));

  await runPerItem('payment_gateways', prev?.paymentGateways, next.paymentGateways, (pg, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'provider', 'enabled', 'payload'],
    vals: [pg.id, pg.storeId, tid, pg.provider, Boolean(pg.enabled), JSON.stringify(pg)],
    conflictUpdate: 'UPDATE SET enabled = EXCLUDED.enabled, payload = EXCLUDED.payload',
  }));

  await runPerItem('sales_channels', prev?.salesChannels, next.salesChannels, (sc, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'type', 'enabled', 'payload'],
    vals: [sc.id, sc.storeId, tid, sc.provider, sc.status === 'connected', JSON.stringify(sc)],
    conflictUpdate: 'UPDATE SET enabled = EXCLUDED.enabled, payload = EXCLUDED.payload',
  }));

  await runPerItem('connector_configs', prev?.connectorConfigs, next.connectorConfigs, (cc, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'provider_id', 'enabled', 'payload', 'updated_at'],
    vals: [cc.id, cc.storeId, tid, cc.provider, Boolean(cc.enabled), JSON.stringify(cc), new Date().toISOString()],
    conflictUpdate: 'UPDATE SET enabled = EXCLUDED.enabled, payload = EXCLUDED.payload, updated_at = NOW()',
  }));

  await runPerItem('marketplace_listings', prev?.marketplaceListings, next.marketplaceListings, (ml, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'product_id', 'provider_id', 'external_id', 'payload'],
    vals: [ml.id, ml.storeId, tid, ml.productId, ml.provider, ml.externalListingId ?? '', JSON.stringify(ml)],
    conflictUpdate: 'UPDATE SET external_id = EXCLUDED.external_id, payload = EXCLUDED.payload',
  }));

  await runPerItem('logistics_shipments', prev?.logisticsShipments, next.logisticsShipments, (ls, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'order_id', 'provider_id', 'awb', 'status', 'payload'],
    vals: [ls.id, ls.storeId, tid, ls.orderId, ls.provider, ls.awbNumber ?? '', ls.status ?? 'created', JSON.stringify(ls)],
    conflictUpdate: 'UPDATE SET awb = EXCLUDED.awb, status = EXCLUDED.status, payload = EXCLUDED.payload',
  }));

  await runPerItem('logistics_manifests', prev?.logisticsManifests, next.logisticsManifests, (lm, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'provider_id', 'payload'],
    vals: [lm.id, lm.storeId, tid, lm.provider, JSON.stringify(lm)],
    conflictUpdate: 'UPDATE SET payload = EXCLUDED.payload',
  }));

  await runPerItem('cod_remittances', prev?.codRemittances, next.codRemittances, (cr, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'provider_id', 'status', 'payload'],
    vals: [cr.id, cr.storeId, tid, cr.provider, cr.status ?? 'pending', JSON.stringify(cr)],
    conflictUpdate: 'UPDATE SET status = EXCLUDED.status, payload = EXCLUDED.payload',
  }));

  await runPerItem('connector_sync_logs', prev?.connectorSyncLogs, next.connectorSyncLogs, (csl, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'provider_id', 'status', 'payload', 'created_at'],
    vals: [csl.id, csl.storeId, tid, csl.provider, csl.status ?? 'success', JSON.stringify(csl), csl.at || new Date().toISOString()],
    conflictUpdate: 'NOTHING',
  }), { appendOnly: true });

  await runPerItem('pos_sessions', prev?.posSessions, next.posSessions, (ps, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'status', 'payload'],
    vals: [ps.id, ps.storeId, tid, ps.status ?? 'open', JSON.stringify(ps)],
    conflictUpdate: 'UPDATE SET status = EXCLUDED.status, payload = EXCLUDED.payload',
  }));

  await runPerItem('pos_held_carts', prev?.posHeldCarts, next.posHeldCarts, (hc, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'warehouse_id', 'label', 'payload', 'created_at'],
    vals: [hc.id, hc.storeId, tid, hc.warehouseId ?? '', hc.label ?? '', JSON.stringify(hc), hc.createdAt || new Date().toISOString()],
    conflictUpdate: 'UPDATE SET warehouse_id = EXCLUDED.warehouse_id, label = EXCLUDED.label, payload = EXCLUDED.payload',
  }));

  await runPerItem('pos_service_orders', prev?.posServiceOrders, next.posServiceOrders, (so, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'ticket_number', 'kind', 'status', 'payload', 'updated_at'],
    vals: [so.id, so.storeId, tid, so.ticketNumber ?? '', so.kind ?? 'service_bay', so.status ?? 'intake', JSON.stringify(so), so.updatedAt || new Date().toISOString()],
    conflictUpdate: 'UPDATE SET ticket_number = EXCLUDED.ticket_number, kind = EXCLUDED.kind, status = EXCLUDED.status, payload = EXCLUDED.payload, updated_at = EXCLUDED.updated_at',
  }));

  await runPerItem('store_industry_configs', prev?.storeIndustryConfigs, next.storeIndustryConfigs, (sc, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'industry_id', 'blueprint_version', 'config', 'updated_at'],
    vals: [sc.id, sc.storeId, tid, sc.industryId, sc.blueprintVersion ?? 1, JSON.stringify(sc), sc.updatedAt || new Date().toISOString()],
    conflictUpdate: 'UPDATE SET industry_id = EXCLUDED.industry_id, blueprint_version = EXCLUDED.blueprint_version, config = EXCLUDED.config, updated_at = EXCLUDED.updated_at',
  }));

  await runPerItem('product_compatibility', prev?.productCompatibility, next.productCompatibility, (pc, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'product_id', 'dimension_type', 'make', 'model', 'year_from', 'year_to', 'trim', 'notes'],
    vals: [pc.id, pc.storeId, tid, pc.productId, pc.dimensionType ?? 'vehicle', pc.make ?? '', pc.model ?? '', pc.yearFrom ?? null, pc.yearTo ?? null, pc.trim ?? '', pc.notes ?? ''],
    conflictUpdate: 'UPDATE SET dimension_type = EXCLUDED.dimension_type, make = EXCLUDED.make, model = EXCLUDED.model, year_from = EXCLUDED.year_from, year_to = EXCLUDED.year_to, trim = EXCLUDED.trim, notes = EXCLUDED.notes',
  }));

  await runPerItem('inventory_units', prev?.inventoryUnits, next.inventoryUnits, (iu, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'product_id', 'variant_id', 'warehouse_id', 'serial_or_vin', 'batch_or_isbn', 'status', 'expiry_or_warranty_end', 'metadata', 'created_at'],
    vals: [iu.id, iu.storeId, tid, iu.productId, iu.variantId ?? '', iu.warehouseId, iu.serialOrVin ?? '', iu.batchOrIsbn ?? '', iu.status ?? 'available', iu.expiryOrWarrantyEnd ?? '', JSON.stringify(iu.metadata ?? {}), iu.createdAt || new Date().toISOString()],
    conflictUpdate: 'UPDATE SET variant_id = EXCLUDED.variant_id, warehouse_id = EXCLUDED.warehouse_id, serial_or_vin = EXCLUDED.serial_or_vin, batch_or_isbn = EXCLUDED.batch_or_isbn, status = EXCLUDED.status, expiry_or_warranty_end = EXCLUDED.expiry_or_warranty_end, metadata = EXCLUDED.metadata',
  }));

  const ibDiff = diffByKey(prev?.industryBlueprints, next.industryBlueprints, (ib) => ib.id);
  for (const id of ibDiff.deletedKeys) {
    const old = (prev?.industryBlueprints ?? []).find((x) => x.id === id);
    if (old?.tenantId) await ensureTenantRls(old.tenantId);
    await client.query('DELETE FROM industry_blueprints WHERE id = $1', [id]);
  }
  for (const ib of ibDiff.upserts) {
    if (ib.tenantId) await ensureTenantRls(ib.tenantId);
    await client.query(
      `INSERT INTO industry_blueprints (id, tenant_id, slug, name, version, is_system, definition, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET slug = EXCLUDED.slug, name = EXCLUDED.name, version = EXCLUDED.version, definition = EXCLUDED.definition, updated_at = NOW()`,
      [ib.id, ib.tenantId ?? null, ib.slug, ib.name, ib.version ?? 1, Boolean(ib.isSystem), JSON.stringify(ib)],
    );
  }

  await runPerItem('api_keys', prev?.apiKeys, next.apiKeys, (ak, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'name', 'key_prefix', 'payload'],
    vals: [ak.id, ak.storeId, tid, ak.name, ak.prefix ?? '', JSON.stringify(ak)],
    conflictUpdate: 'UPDATE SET name = EXCLUDED.name, payload = EXCLUDED.payload',
  }));

  await runPerItem('webhooks', prev?.webhooks, next.webhooks, (wh, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'url', 'active', 'payload'],
    vals: [wh.id, wh.storeId, tid, wh.url, Boolean(wh.active), JSON.stringify(wh)],
    conflictUpdate: 'UPDATE SET url = EXCLUDED.url, active = EXCLUDED.active, payload = EXCLUDED.payload',
  }));

  await runPerItem('automation_rules', prev?.automationRules, next.automationRules, (ar, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'name', 'enabled', 'payload'],
    vals: [ar.id, ar.storeId, tid, ar.name, Boolean(ar.active), JSON.stringify(ar)],
    conflictUpdate: 'UPDATE SET name = EXCLUDED.name, enabled = EXCLUDED.enabled, payload = EXCLUDED.payload',
  }));

  await runPerItem('automation_logs', prev?.automationLogs, next.automationLogs, (al, tid) => ({
    cols: ['id', 'store_id', 'tenant_id', 'rule_id', 'status', 'payload', 'created_at'],
    vals: [al.id, al.storeId, tid, al.ruleId ?? '', al.status ?? 'executed', JSON.stringify(al), al.at || new Date().toISOString()],
    conflictUpdate: 'NOTHING',
  }), { appendOnly: true });

  // Tenant-level tables: background_jobs, audit_logs
  const bjDiff = diffByKey(prev?.backgroundJobs, next.backgroundJobs, (j) => j.id);
  for (const j of bjDiff.upserts) {
    if (!validTenantIds.has(j.tenantId)) continue;
    await ensureTenantRls(j.tenantId);
    await client.query(
      `INSERT INTO background_jobs (id, tenant_id, store_id, queue, status, attempts, payload, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,NOW())
       ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, attempts = EXCLUDED.attempts, payload = EXCLUDED.payload, updated_at = NOW()`,
      [j.id, j.tenantId, j.storeId ?? null, j.queue ?? 'emails', j.status ?? 'queued', j.attempts ?? 0, JSON.stringify(j), j.createdAt || new Date().toISOString()],
    );
  }

  const alDiff = diffByKey(prev?.auditLogs, next.auditLogs, (a) => a.id);
  for (const a of alDiff.upserts) {
    if (!validTenantIds.has(a.tenantId)) continue;
    await ensureTenantRls(a.tenantId);
    await client.query(
      `INSERT INTO audit_logs (id, tenant_id, store_id, actor, action, payload, created_at)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7) ON CONFLICT (id) DO NOTHING`,
      [a.id, a.tenantId, a.storeId ?? null, a.actor ?? 'system', a.action, JSON.stringify(a), a.at || new Date().toISOString()],
    );
  }

  if (tenantDiff.deletedKeys.length > 0) {
    await client.query('DELETE FROM tenants WHERE id = ANY($1::text[])', [tenantDiff.deletedKeys]);
  }
}

/**
 * Full relational sync wrapper (used during initial seed).
 */
export async function syncStateToRelationalTables(
  client: PoolClient,
  snapshot: DatabaseState,
): Promise<void> {
  await syncStateDiffToRelationalTables(client, null, snapshot);
}

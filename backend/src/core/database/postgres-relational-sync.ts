import type { PoolClient } from 'pg';
import type { DatabaseState } from '../../../../shared/types';

/**
 * Synchronizes the core multi-tenant entities from a DatabaseState snapshot into
 * the normalized PostgreSQL relational tables (tenants, merchant_users, stores,
 * categories, products, warehouses, suppliers, customers, orders, purchase_orders,
 * stock_movements) inside an active transaction, enforcing `app.current_tenant_id`
 * for strict Row-Level Security (FORCE RLS).
 */
export async function syncStateToRelationalTables(
  client: PoolClient,
  snapshot: DatabaseState,
): Promise<void> {
  // 1. Global tables (tenants, merchant_users)
  for (const t of snapshot.tenants) {
    await client.query(
      `INSERT INTO tenants (id, name, slug, plan, status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         slug = EXCLUDED.slug,
         plan = EXCLUDED.plan,
         status = EXCLUDED.status`,
      [t.id, t.name, t.slug, t.plan, t.status, t.createdAt || new Date().toISOString()],
    );
  }

  const validTenantIds = new Set(snapshot.tenants.map((t) => t.id));
  for (const u of snapshot.users) {
    if (!validTenantIds.has(u.tenantId)) continue;
    await client.query(
      `INSERT INTO merchant_users (
         id, tenant_id, email, name, password_hash, password_salt,
         email_verified, platform_role, store_roles, created_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
       ON CONFLICT (id) DO UPDATE SET
         tenant_id = EXCLUDED.tenant_id,
         email = EXCLUDED.email,
         name = EXCLUDED.name,
         password_hash = EXCLUDED.password_hash,
         password_salt = EXCLUDED.password_salt,
         email_verified = EXCLUDED.email_verified,
         platform_role = EXCLUDED.platform_role,
         store_roles = EXCLUDED.store_roles`,
      [
        u.id,
        u.tenantId,
        u.email,
        u.name,
        u.passwordHash,
        u.passwordSalt,
        Boolean(u.emailVerified),
        u.platformRole,
        JSON.stringify(u.storeRoles ?? {}),
        u.createdAt || new Date().toISOString(),
      ],
    );
  }

  // 2. Tenant-isolated tables (enforcing FORCE RLS via app.current_tenant_id)
  for (const tenant of snapshot.tenants) {
    const tid = tenant.id;
    await client.query(`SELECT set_config('app.current_tenant_id', $1, true)`, [tid]);

    const stores = snapshot.stores.filter((s) => s.tenantId === tid);
    const validStoreIds = new Set(stores.map((s) => s.id));
    const categories = snapshot.categories.filter((c) => c.tenantId === tid && validStoreIds.has(c.storeId));
    const validCategoryIds = new Set(categories.map((c) => c.id));
    const products = snapshot.products.filter((p) => p.tenantId === tid && validStoreIds.has(p.storeId));
    const validProductIds = new Set(products.map((p) => p.id));
    const warehouses = snapshot.warehouses.filter((w) => w.tenantId === tid && validStoreIds.has(w.storeId));
    const validWarehouseIds = new Set(warehouses.map((w) => w.id));
    const suppliers = snapshot.suppliers.filter((sup) => sup.tenantId === tid && validStoreIds.has(sup.storeId));
    const validSupplierIds = new Set(suppliers.map((sup) => sup.id));
    const customers = snapshot.customers.filter((c) => c.tenantId === tid && validStoreIds.has(c.storeId));
    const validCustomerIds = new Set(customers.map((c) => c.id));
    const orders = snapshot.orders.filter((o) => o.tenantId === tid && validStoreIds.has(o.storeId));
    const purchaseOrders = snapshot.purchaseOrders.filter(
      (po) =>
        po.tenantId === tid &&
        validStoreIds.has(po.storeId) &&
        validSupplierIds.has(po.supplierId) &&
        validWarehouseIds.has(po.warehouseId),
    );
    const stockMovements = snapshot.stockMovements.filter(
      (m) =>
        m.tenantId === tid &&
        validStoreIds.has(m.storeId) &&
        validProductIds.has(m.productId) &&
        validWarehouseIds.has(m.warehouseId),
    );

    // Remove deleted records in reverse FK order before upserts to avoid unique constraint conflicts
    await client.query('DELETE FROM stock_movements WHERE tenant_id = $1 AND NOT (id = ANY($2::text[]))', [
      tid,
      stockMovements.map((x) => x.id),
    ]);
    await client.query('DELETE FROM purchase_orders WHERE tenant_id = $1 AND NOT (id = ANY($2::text[]))', [
      tid,
      purchaseOrders.map((x) => x.id),
    ]);
    await client.query('DELETE FROM orders WHERE tenant_id = $1 AND NOT (id = ANY($2::text[]))', [
      tid,
      orders.map((x) => x.id),
    ]);
    await client.query('DELETE FROM customers WHERE tenant_id = $1 AND NOT (id = ANY($2::text[]))', [
      tid,
      customers.map((x) => x.id),
    ]);
    await client.query('DELETE FROM suppliers WHERE tenant_id = $1 AND NOT (id = ANY($2::text[]))', [
      tid,
      suppliers.map((x) => x.id),
    ]);
    await client.query('DELETE FROM warehouses WHERE tenant_id = $1 AND NOT (id = ANY($2::text[]))', [
      tid,
      warehouses.map((x) => x.id),
    ]);
    await client.query('DELETE FROM products WHERE tenant_id = $1 AND NOT (id = ANY($2::text[]))', [
      tid,
      products.map((x) => x.id),
    ]);
    await client.query('DELETE FROM categories WHERE tenant_id = $1 AND NOT (id = ANY($2::text[]))', [
      tid,
      categories.map((x) => x.id),
    ]);
    await client.query('DELETE FROM stores WHERE tenant_id = $1 AND NOT (id = ANY($2::text[]))', [
      tid,
      stores.map((x) => x.id),
    ]);

    for (const s of stores) {
      await client.query(
        `INSERT INTO stores (
           id, tenant_id, name, slug, tagline, logo_text, email, phone, address,
           country, default_currency, supported_currencies, default_locale, supported_locales,
           timezone, custom_domain, active_theme_id, published, seo_title, seo_description,
           tax_inclusive_pricing, guest_checkout_enabled, analytics_ga_id, meta_pixel_id, created_at
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8, $9,
           $10, $11, $12::jsonb, $13, $14::jsonb,
           $15, $16, $17, $18, $19, $20,
           $21, $22, $23, $24, $25
         )
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           slug = EXCLUDED.slug,
           tagline = EXCLUDED.tagline,
           logo_text = EXCLUDED.logo_text,
           email = EXCLUDED.email,
           phone = EXCLUDED.phone,
           address = EXCLUDED.address,
           country = EXCLUDED.country,
           default_currency = EXCLUDED.default_currency,
           supported_currencies = EXCLUDED.supported_currencies,
           default_locale = EXCLUDED.default_locale,
           supported_locales = EXCLUDED.supported_locales,
           timezone = EXCLUDED.timezone,
           custom_domain = EXCLUDED.custom_domain,
           active_theme_id = EXCLUDED.active_theme_id,
           published = EXCLUDED.published,
           seo_title = EXCLUDED.seo_title,
           seo_description = EXCLUDED.seo_description,
           tax_inclusive_pricing = EXCLUDED.tax_inclusive_pricing,
           guest_checkout_enabled = EXCLUDED.guest_checkout_enabled,
           analytics_ga_id = EXCLUDED.analytics_ga_id,
           meta_pixel_id = EXCLUDED.meta_pixel_id`,
        [
          s.id,
          s.tenantId,
          s.name,
          s.slug,
          s.tagline ?? '',
          s.logoText ?? '',
          s.email,
          s.phone ?? '',
          s.address ?? '',
          s.country ?? 'US',
          s.defaultCurrency ?? 'USD',
          JSON.stringify(s.supportedCurrencies ?? ['USD']),
          s.defaultLocale ?? 'en-US',
          JSON.stringify(s.supportedLocales ?? ['en-US']),
          s.timezone ?? 'UTC',
          s.customDomain ?? '',
          s.activeThemeId ?? 'minimal-luxury',
          Boolean(s.published),
          s.seoTitle ?? '',
          s.seoDescription ?? '',
          Boolean(s.taxInclusivePricing),
          Boolean(s.guestCheckoutEnabled),
          s.analyticsGaId ?? '',
          s.metaPixelId ?? '',
          s.createdAt || new Date().toISOString(),
        ],
      );
    }

    for (const c of categories) {
      await client.query(
        `INSERT INTO categories (id, store_id, tenant_id, name, slug, parent_id, description, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           slug = EXCLUDED.slug,
           parent_id = EXCLUDED.parent_id,
           description = EXCLUDED.description,
           sort_order = EXCLUDED.sort_order`,
        [
          c.id,
          c.storeId,
          c.tenantId,
          c.name,
          c.slug,
          c.parentId && validCategoryIds.has(c.parentId) ? c.parentId : null,
          c.description ?? '',
          c.sortOrder ?? 0,
        ],
      );
    }

    for (const p of products) {
      await client.query(
        `INSERT INTO products (
           id, store_id, tenant_id, title, slug, description, type, status, featured,
           category_id, tags, sku, barcode, price, compare_at_price, cost_price,
           stock, reserved_stock, low_stock_threshold, weight_kg, dimensions_cm,
           images, variants, attributes, custom_fields, volume_tiers, bundle_items,
           translations, seo_title, seo_description, taxable, created_at, updated_at
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8, $9,
           $10, $11::jsonb, $12, $13, $14, $15, $16,
           $17, $18, $19, $20, $21,
           $22::jsonb, $23::jsonb, $24::jsonb, $25::jsonb, $26::jsonb, $27::jsonb,
           $28::jsonb, $29, $30, $31, $32, $33
         )
         ON CONFLICT (id) DO UPDATE SET
           title = EXCLUDED.title,
           slug = EXCLUDED.slug,
           description = EXCLUDED.description,
           type = EXCLUDED.type,
           status = EXCLUDED.status,
           featured = EXCLUDED.featured,
           category_id = EXCLUDED.category_id,
           tags = EXCLUDED.tags,
           sku = EXCLUDED.sku,
           barcode = EXCLUDED.barcode,
           price = EXCLUDED.price,
           compare_at_price = EXCLUDED.compare_at_price,
           cost_price = EXCLUDED.cost_price,
           stock = EXCLUDED.stock,
           reserved_stock = EXCLUDED.reserved_stock,
           low_stock_threshold = EXCLUDED.low_stock_threshold,
           weight_kg = EXCLUDED.weight_kg,
           dimensions_cm = EXCLUDED.dimensions_cm,
           images = EXCLUDED.images,
           variants = EXCLUDED.variants,
           attributes = EXCLUDED.attributes,
           custom_fields = EXCLUDED.custom_fields,
           volume_tiers = EXCLUDED.volume_tiers,
           bundle_items = EXCLUDED.bundle_items,
           translations = EXCLUDED.translations,
           seo_title = EXCLUDED.seo_title,
           seo_description = EXCLUDED.seo_description,
           taxable = EXCLUDED.taxable,
           updated_at = EXCLUDED.updated_at`,
        [
          p.id,
          p.storeId,
          p.tenantId,
          p.title,
          p.slug,
          p.description ?? '',
          p.type ?? 'physical',
          p.status ?? 'active',
          Boolean(p.featured),
          p.categoryId && validCategoryIds.has(p.categoryId) ? p.categoryId : null,
          JSON.stringify(p.tags ?? []),
          p.sku,
          p.barcode ?? '',
          p.price ?? 0,
          p.compareAtPrice ?? null,
          p.costPrice ?? 0,
          Math.max(0, Math.floor(p.stock ?? 0)),
          Math.max(0, Math.floor(p.reservedStock ?? 0)),
          p.lowStockThreshold ?? 5,
          p.weightKg ?? 0,
          p.dimensionsCm ?? '',
          JSON.stringify(p.images ?? []),
          JSON.stringify(p.variants ?? []),
          JSON.stringify(p.attributes ?? {}),
          JSON.stringify(p.customFields ?? {}),
          JSON.stringify(p.volumeTiers ?? []),
          JSON.stringify(p.bundleItems ?? []),
          JSON.stringify(p.translations ?? {}),
          p.seoTitle ?? '',
          p.seoDescription ?? '',
          p.taxable ?? true,
          p.createdAt || new Date().toISOString(),
          p.updatedAt || p.createdAt || new Date().toISOString(),
        ],
      );
    }

    for (const w of warehouses) {
      await client.query(
        `INSERT INTO warehouses (id, store_id, tenant_id, name, code, address, is_pos_location, is_default)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           code = EXCLUDED.code,
           address = EXCLUDED.address,
           is_pos_location = EXCLUDED.is_pos_location,
           is_default = EXCLUDED.is_default`,
        [w.id, w.storeId, w.tenantId, w.name, w.code, w.address ?? '', Boolean(w.isPosLocation), Boolean(w.isDefault)],
      );
    }

    for (const sup of suppliers) {
      await client.query(
        `INSERT INTO suppliers (id, store_id, tenant_id, name, contact_name, email, lead_time_days, currency)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           contact_name = EXCLUDED.contact_name,
           email = EXCLUDED.email,
           lead_time_days = EXCLUDED.lead_time_days,
           currency = EXCLUDED.currency`,
        [sup.id, sup.storeId, sup.tenantId, sup.name, sup.contactName ?? '', sup.email, sup.leadTimeDays ?? 7, sup.currency ?? 'USD'],
      );
    }

    for (const c of customers) {
      await client.query(
        `INSERT INTO customers (
           id, store_id, tenant_id, email, name, phone, customer_group,
           tags, notes, store_credit, loyalty_points, addresses, total_spent, order_count, created_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12::jsonb, $13, $14, $15)
         ON CONFLICT (id) DO UPDATE SET
           email = EXCLUDED.email,
           name = EXCLUDED.name,
           phone = EXCLUDED.phone,
           customer_group = EXCLUDED.customer_group,
           tags = EXCLUDED.tags,
           notes = EXCLUDED.notes,
           store_credit = EXCLUDED.store_credit,
           loyalty_points = EXCLUDED.loyalty_points,
           addresses = EXCLUDED.addresses,
           total_spent = EXCLUDED.total_spent,
           order_count = EXCLUDED.order_count`,
        [
          c.id,
          c.storeId,
          c.tenantId,
          c.email,
          c.name,
          c.phone ?? '',
          c.group ?? 'retail',
          JSON.stringify(c.tags ?? []),
          c.notes ?? '',
          c.storeCredit ?? 0,
          c.loyaltyPoints ?? 0,
          JSON.stringify(c.addresses ?? []),
          c.totalSpent ?? 0,
          c.orderCount ?? 0,
          c.createdAt || new Date().toISOString(),
        ],
      );
    }

    for (const o of orders) {
      await client.query(
        `INSERT INTO orders (
           id, store_id, tenant_id, order_number, channel, customer_id, customer_name, customer_email,
           currency, exchange_rate_to_base, status, payment_status, fulfillment_status, payment_provider,
           items, subtotal, discount_total, gift_card_redeemed, shipping_total, tax_total, total,
           refunded_total, shipping_address, tracking_number, carrier, history, created_at, updated_at
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8,
           $9, $10, $11, $12, $13, $14,
           $15::jsonb, $16, $17, $18, $19, $20, $21,
           $22, $23::jsonb, $24, $25, $26::jsonb, $27, $28
         )
         ON CONFLICT (id) DO UPDATE SET
           status = EXCLUDED.status,
           payment_status = EXCLUDED.payment_status,
           fulfillment_status = EXCLUDED.fulfillment_status,
           payment_provider = EXCLUDED.payment_provider,
           items = EXCLUDED.items,
           subtotal = EXCLUDED.subtotal,
           discount_total = EXCLUDED.discount_total,
           gift_card_redeemed = EXCLUDED.gift_card_redeemed,
           shipping_total = EXCLUDED.shipping_total,
           tax_total = EXCLUDED.tax_total,
           total = EXCLUDED.total,
           refunded_total = EXCLUDED.refunded_total,
           shipping_address = EXCLUDED.shipping_address,
           tracking_number = EXCLUDED.tracking_number,
           carrier = EXCLUDED.carrier,
           history = EXCLUDED.history,
           updated_at = EXCLUDED.updated_at`,
        [
          o.id,
          o.storeId,
          o.tenantId,
          o.orderNumber,
          o.channel ?? 'storefront',
          o.customerId && validCustomerIds.has(o.customerId) ? o.customerId : null,
          o.customerName,
          o.customerEmail,
          o.currency ?? 'USD',
          o.exchangeRateToBase ?? 1,
          o.status ?? 'pending',
          o.paymentStatus ?? 'unpaid',
          o.fulfillmentStatus ?? 'unfulfilled',
          o.paymentProvider ?? 'cod',
          JSON.stringify(o.items ?? []),
          o.subtotal ?? 0,
          o.discountTotal ?? 0,
          o.giftCardRedeemed ?? 0,
          o.shippingTotal ?? 0,
          o.taxTotal ?? 0,
          o.total ?? 0,
          o.refundedTotal ?? 0,
          JSON.stringify(o.shippingAddress ?? {}),
          o.trackingNumber ?? null,
          o.carrier ?? null,
          JSON.stringify(o.history ?? []),
          o.createdAt || new Date().toISOString(),
          o.updatedAt || o.createdAt || new Date().toISOString(),
        ],
      );
    }

    for (const po of purchaseOrders) {
      await client.query(
        `INSERT INTO purchase_orders (
           id, store_id, tenant_id, po_number, supplier_id, warehouse_id,
           status, expected_date, items, total_cost, created_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)
         ON CONFLICT (id) DO UPDATE SET
           status = EXCLUDED.status,
           expected_date = EXCLUDED.expected_date,
           items = EXCLUDED.items,
           total_cost = EXCLUDED.total_cost`,
        [
          po.id,
          po.storeId,
          po.tenantId,
          po.poNumber,
          po.supplierId,
          po.warehouseId,
          po.status ?? 'draft',
          po.expectedDate ?? '',
          JSON.stringify(po.items ?? []),
          po.totalCost ?? 0,
          po.createdAt || new Date().toISOString(),
        ],
      );
    }

    for (const m of stockMovements) {
      await client.query(
        `INSERT INTO stock_movements (
           id, store_id, tenant_id, product_id, warehouse_id,
           delta, reason, reference_id, actor, created_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (id) DO NOTHING`,
        [
          m.id,
          m.storeId,
          m.tenantId,
          m.productId,
          m.warehouseId,
          m.delta,
          m.reason,
          m.referenceId ?? '',
          m.actor,
          m.createdAt || new Date().toISOString(),
        ],
      );
    }
  }

  await client.query('DELETE FROM merchant_users WHERE NOT (id = ANY($1::text[]))', [
    snapshot.users.map((u) => u.id),
  ]);
  await client.query('DELETE FROM tenants WHERE NOT (id = ANY($1::text[]))', [
    snapshot.tenants.map((t) => t.id),
  ]);
}

#!/usr/bin/env tsx
/**
 * Populate sample sandbox data (categories, products, customers, discounts, orders)
 * for a specific registered user's store.
 *
 * Usage:
 *   npm run seed:sandbox -- --email merchant@example.com
 *   npm run seed:sandbox -- --email merchant@example.com --store my-store-slug
 */
import 'dotenv/config';
import 'reflect-metadata';
import crypto from 'node:crypto';
import { DatabaseService } from '../backend/src/core/database/database.service';
import { GENERATED_IMAGES } from '../backend/src/core/database/seed-data';

function parseArgs(): { email?: string; storeSlug?: string } {
  const args = process.argv.slice(2);
  let email: string | undefined;
  let storeSlug: string | undefined;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--email' && args[i + 1]) {
      email = args[++i].trim().toLowerCase();
    } else if (args[i] === '--store' && args[i + 1]) {
      storeSlug = args[++i].trim().toLowerCase();
    }
  }
  return { email, storeSlug };
}

function id(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

async function main() {
  const { email, storeSlug } = parseArgs();
  if (!email) {
    console.error('Usage: npm run seed:sandbox -- --email <user-email> [--store <store-slug>]');
    process.exit(1);
  }

  const db = new DatabaseService();
  await db.ensureInitialized();

  const summary = await db.mutate((draft) => {
    const user = draft.users.find((u) => u.email.toLowerCase() === email);
    if (!user) {
      throw new Error(`No registered user found with email "${email}". Please register first.`);
    }

    const store = storeSlug
      ? draft.stores.find((s) => s.slug.toLowerCase() === storeSlug && s.tenantId === user.tenantId)
      : draft.stores.find((s) => s.tenantId === user.tenantId && Boolean(user.storeRoles[s.id]));

    if (!store) {
      throw new Error(`No store found for user "${email}"${storeSlug ? ` with slug "${storeSlug}"` : ''}.`);
    }

    if (store.environmentMode === 'production') {
      throw new Error(
        `Refusing to seed dummy data into "${store.name}" because it is in PRODUCTION mode. Switch it to Sandbox in the UI first.`,
      );
    }

    const now = new Date().toISOString();
    const wh =
      draft.warehouses.find((w) => w.storeId === store.id && w.tenantId === store.tenantId) ??
      (() => {
        const created = {
          id: id('wh'),
          storeId: store.id,
          tenantId: store.tenantId,
          name: 'Sandbox Main Warehouse',
          code: 'SBX-01',
          address: '100 Sandbox Way',
          isPosLocation: true,
          isDefault: true,
        };
        draft.warehouses.push(created);
        return created;
      })();

    const catLightingId = id('cat');
    const catCeramicsId = id('cat');
    draft.categories.push(
      {
        id: catLightingId,
        storeId: store.id,
        tenantId: store.tenantId,
        name: 'Architectural Lighting',
        slug: `lighting-${crypto.randomBytes(2).toString('hex')}`,
        parentId: null,
        description: 'Sample sandbox lighting collection.',
        sortOrder: 1,
      },
      {
        id: catCeramicsId,
        storeId: store.id,
        tenantId: store.tenantId,
        name: 'Tableware & Ceramics',
        slug: `ceramics-${crypto.randomBytes(2).toString('hex')}`,
        parentId: null,
        description: 'Sample sandbox ceramics collection.',
        sortOrder: 2,
      },
    );

    const sampleProducts = [
      {
        title: 'Travertine Studio Lamp',
        sku: `SBX-LMP-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        categoryId: catLightingId,
        price: 240,
        compareAtPrice: 280,
        stock: 25,
        image: GENERATED_IMAGES.lampHero,
        description: 'Honed travertine plinth with warm diffused linen shade (Sandbox sample product).',
      },
      {
        title: 'Wheel-Thrown Stoneware Vessel',
        sku: `SBX-VSL-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        categoryId: catCeramicsId,
        price: 95,
        compareAtPrice: undefined,
        stock: 40,
        image: GENERATED_IMAGES.ceramicVessel,
        description: 'Matte mineral-glazed stoneware centerpiece (Sandbox sample product).',
      },
      {
        title: 'Merino Boucle Throw',
        sku: `SBX-THR-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        categoryId: catCeramicsId,
        price: 165,
        compareAtPrice: 195,
        stock: 18,
        image: GENERATED_IMAGES.woolThrow,
        description: 'Heavyweight unbleached merino wool throw (Sandbox sample product).',
      },
      {
        title: 'Precision Pour-Over Kettle',
        sku: `SBX-KTL-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        categoryId: catCeramicsId,
        price: 135,
        compareAtPrice: undefined,
        stock: 30,
        image: GENERATED_IMAGES.kettle,
        description: 'Gooseneck stainless brewing kettle with walnut handle (Sandbox sample product).',
      },
    ];

    const createdProductIds: string[] = [];
    for (const sp of sampleProducts) {
      const pid = id('prod');
      createdProductIds.push(pid);
      draft.products.push({
        id: pid,
        storeId: store.id,
        tenantId: store.tenantId,
        sku: sp.sku,
        title: sp.title,
        slug: sp.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + crypto.randomBytes(2).toString('hex'),
        description: sp.description,
        categoryId: sp.categoryId,
        type: 'physical',
        status: 'active',
        price: sp.price,
        compareAtPrice: sp.compareAtPrice,
        costPrice: Math.round(sp.price * 0.45),
        stock: sp.stock,
        lowStockThreshold: 5,
        weightKg: 1.4,
        dimensionsCm: { length: 24, breadth: 24, height: 18 },
        images: [sp.image],
        tags: ['sandbox', 'featured'],
        attributes: { origin: 'Sandbox Seed', material: 'Natural Craft' },
        variants: [],
        volumeTiers: [],
        createdAt: now,
        updatedAt: now,
      });
      draft.warehouseStocks.push({
        warehouseId: wh.id,
        productId: pid,
        onHand: sp.stock,
        reserved: 0,
      });
    }

    const custId = id('cust');
    draft.customers.push({
      id: custId,
      storeId: store.id,
      tenantId: store.tenantId,
      email: `sandbox.buyer.${crypto.randomBytes(2).toString('hex')}@example.com`,
      name: 'Aria Sandbox Buyer',
      phone: '+1-555-0199',
      group: 'retail',
      tags: ['sandbox'],
      notes: 'Sample sandbox customer',
      storeCredit: 25,
      loyaltyPoints: 240,
      addresses: [
        {
          label: 'Home',
          line1: '420 Cedar Avenue',
          city: 'Seattle',
          region: 'WA',
          postalCode: '98101',
          country: 'US',
        },
      ],
      totalSpent: 240,
      orderCount: 1,
      createdAt: now,
    });

    const discountCode = `SANDBOX15`;
    if (!draft.discounts.some((d) => d.storeId === store.id && d.code === discountCode)) {
      draft.discounts.push({
        id: id('disc'),
        storeId: store.id,
        tenantId: store.tenantId,
        code: discountCode,
        title: 'Sandbox 15% Off Promo',
        type: 'percent',
        value: 15,
        minSubtotal: 50,
        usageCount: 0,
        maxUses: 500,
        active: true,
        startsAt: now,
        endsAt: new Date(Date.now() + 90 * 86_400_000).toISOString(),
      });
    }

    const orderNum = `SBX-${Math.floor(100000 + Math.random() * 899999)}`;
    draft.orders.unshift({
      id: id('ord'),
      storeId: store.id,
      tenantId: store.tenantId,
      orderNumber: orderNum,
      channel: 'storefront',
      customerId: custId,
      customerName: 'Aria Sandbox Buyer',
      customerEmail: 'sandbox.buyer@example.com',
      currency: store.defaultCurrency,
      exchangeRateToBase: 1,
      status: 'confirmed',
      paymentStatus: 'paid',
      fulfillmentStatus: 'unfulfilled',
      paymentProvider: 'cod',
      items: [
        {
          productId: createdProductIds[0],
          sku: sampleProducts[0].sku,
          title: sampleProducts[0].title,
          quantity: 1,
          unitPrice: sampleProducts[0].price,
          lineTotal: sampleProducts[0].price,
        },
      ],
      subtotal: 240,
      discountTotal: 0,
      giftCardRedeemed: 0,
      shippingTotal: 0,
      shippingMethod: 'Standard Shipping',
      taxTotal: 0,
      total: 240,
      refundedTotal: 0,
      shippingAddress: {
        line1: '420 Cedar Avenue',
        city: 'Seattle',
        region: 'WA',
        postalCode: '98101',
        country: 'US',
      },
      notes: 'Seeded sandbox test order',
      internalComments: [],
      history: [{ at: now, actor: 'seed:sandbox', event: `Sample order ${orderNum} seeded for sandbox testing.` }],
      createdAt: now,
      updatedAt: now,
    });

    return {
      userEmail: user.email,
      storeName: store.name,
      storeSlug: store.slug,
      productsAdded: sampleProducts.length,
      categoriesAdded: 2,
      ordersAdded: 1,
    };
  });

  await db.onModuleDestroy();
  console.log('Sandbox data populated successfully:', JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error('Sandbox seed failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});

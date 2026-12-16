import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAvailableToPromise,
  calculateBundleStock,
  calculateCheckoutTotals,
  calculateOptionPriceDelta,
  computeRelativeExchangeRate,
  computeStoreAnalytics,
  evaluateAutomationRule,
  formatMoney,
  getVolumeDiscountedUnitPrice,
  isPrivateOrLocalHostname,
  sanitizeUrl,
  validateOrderTransition,
} from './commerce-engine';
import { ALL_THEMES, THEME_CARD_VARIANTS, THEME_HERO_LAYOUTS, VALID_THEME_IDS } from './theme-catalog';
import { getCountryAndMajorCurrencies, getCountryAndMajorLocales, INDIAN_LOCALE_CODES } from './markets-catalog';
import { getContrastRatio, getContrastTextColor } from './theme-utils';
import { buildThemePreset } from '../backend/src/core/database/seed-data';
import {
  generatePaytmChecksum,
  generatePhonePeXVerify,
  verifyPaytmChecksum,
  verifyPhonePeXVerify,
} from '../backend/src/modules/storefront/payment-gateways.service';
import type { AutomationRule, Discount, GiftCard, Order, Product, ShippingZone, TaxRule } from './types';

const sampleProduct: Product = {
  id: 'p-1',
  storeId: 's-1',
  tenantId: 't-1',
  title: 'Travertine Table Lamp',
  slug: 'travertine-lamp',
  description: 'Hand-finished brass and travertine.',
  type: 'physical',
  status: 'active',
  featured: true,
  categoryId: 'c-1',
  tags: ['lighting'],
  sku: 'AL-LAMP-01',
  barcode: '890123456001',
  price: 200,
  costPrice: 80,
  stock: 20,
  reservedStock: 2,
  lowStockThreshold: 5,
  weightKg: 3.5,
  dimensionsCm: '24x24x42',
  images: ['/lamp.jpg'],
  variants: [],
  productOptions: [
    {
      id: 'opt_finish',
      name: 'Finish',
      type: 'swatch',
      required: true,
      choices: [
        { id: 'c_brass', label: 'Brushed Brass', priceDelta: 0, colorHex: '#B89B5E' },
        { id: 'c_walnut', label: 'Smoked Walnut', priceDelta: 25, colorHex: '#4E3524' },
      ],
    },
    {
      id: 'opt_addon',
      name: 'Extras',
      type: 'checkbox',
      required: false,
      choices: [
        { id: 'c_gift', label: 'Gift Wrap', priceDelta: 10 },
        { id: 'c_bulb', label: 'Warm LED Bulb', priceDelta: 15 },
      ],
    },
    {
      id: 'opt_engrave',
      name: 'Engraving',
      type: 'text',
      required: false,
      priceDelta: 12,
    },
  ],
  attributes: {},
  customFields: {},
  volumeTiers: [{ minQty: 3, discountPercent: 10 }],
  bundleItems: [],
  seoTitle: 'Travertine Lamp',
  seoDescription: 'Lamp',
  taxable: true,
  rating: 4.9,
  reviewCount: 12,
  translations: {},
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

test('order state machine enforces valid transitions', () => {
  assert.equal(validateOrderTransition('pending', 'confirmed'), true);
  assert.equal(validateOrderTransition('processing', 'shipped'), true);
  assert.equal(validateOrderTransition('cancelled', 'shipped'), false);
  assert.equal(validateOrderTransition('refunded', 'confirmed'), false);
});

test('inventory ATP and bundle stock prevent overselling', () => {
  assert.equal(calculateAvailableToPromise(15, 4), 11);
  assert.equal(calculateAvailableToPromise(3, 5), 0);
  assert.equal(
    calculateBundleStock(
      [
        { productId: 'a', quantity: 2 },
        { productId: 'b', quantity: 1 },
      ],
      { a: 7, b: 5 },
    ),
    3,
  );
});

test('volume tier pricing applies highest qualifying tier', () => {
  assert.equal(getVolumeDiscountedUnitPrice(200, 1, sampleProduct.volumeTiers), 200);
  assert.equal(getVolumeDiscountedUnitPrice(200, 3, sampleProduct.volumeTiers), 180);
});

test('INR currency formats with Indian numbering system and rupee symbol', () => {
  const formatted = formatMoney(124500, 'INR');
  assert.ok(formatted.includes('₹'), `Expected ₹ symbol in "${formatted}"`);
  assert.ok(formatted.includes('1,24,500.00'), `Expected en-IN lakh grouping in "${formatted}"`);
});

test('product option modifiers compute price delta and apply to INR India GST checkout', () => {
  const delta = calculateOptionPriceDelta(sampleProduct, {
    Finish: 'Smoked Walnut',
    Extras: ['Gift Wrap', 'Warm LED Bulb'],
    Engraving: 'A & M',
  });
  // +25 (Walnut) + 10 (Gift Wrap) + 15 (Bulb) + 12 (Engraving) = +62
  assert.equal(delta, 62);

  const indiaZones: ShippingZone[] = [
    {
      id: 'z-in',
      storeId: 's-1',
      tenantId: 't-1',
      name: 'India Domestic',
      countries: ['IN'],
      methods: [{ id: 'm-in', name: 'Shiprocket Express', type: 'flat', rate: 10, freeOver: 500, estimatedDays: '2-3 days' }],
    },
  ];
  const gstRules: TaxRule[] = [
    { id: 'tx-gst', storeId: 's-1', tenantId: 't-1', name: 'India GST 18%', country: 'IN', region: '*', ratePercent: 18, appliesToShipping: false, active: true },
  ];

  // Base unit price 200 + 62 options = 262 USD -> 18% GST = 47.16 -> +10 shipping = 319.16 USD
  const quote = calculateCheckoutTotals({
    items: [
      {
        product: sampleProduct,
        quantity: 1,
        selectedOptions: { Finish: 'Smoked Walnut', Extras: ['Gift Wrap', 'Warm LED Bulb'], Engraving: 'A & M' },
      },
    ],
    country: 'IN',
    region: 'MH',
    shippingMethodId: 'm-in',
    discounts: [],
    shippingZones: indiaZones,
    taxRules: gstRules,
    taxInclusivePricing: false,
    exchangeRate: 84.5,
  });

  assert.equal(quote.subtotal, 22139); // 262 * 84.5
  assert.equal(quote.taxTotal, 3985.02); // 47.16 * 84.5
  assert.equal(quote.shippingTotal, 845); // 10 * 84.5
  assert.equal(quote.total, 26969.02);
  assert.ok(quote.lineItems[0].title.includes('Smoked Walnut'));
});

test('checkout calculates coupon, shipping, tax, gift card, and currency accurately', () => {
  const discounts: Discount[] = [
    {
      id: 'd-1',
      storeId: 's-1',
      tenantId: 't-1',
      code: 'WELCOME15',
      title: '15% Off',
      type: 'percentage',
      value: 15,
      automatic: false,
      minOrderValue: 50,
      usageCount: 0,
      active: true,
    },
  ];
  const zones: ShippingZone[] = [
    {
      id: 'z-1',
      storeId: 's-1',
      tenantId: 't-1',
      name: 'US',
      countries: ['US'],
      methods: [{ id: 'm-1', name: 'Flat Ground', type: 'flat', rate: 15, freeOver: 500, estimatedDays: '3-5 days' }],
    },
  ];
  const taxRules: TaxRule[] = [
    { id: 'tx-1', storeId: 's-1', tenantId: 't-1', name: 'CA Sales Tax', country: 'US', region: 'CA', ratePercent: 10, appliesToShipping: false, active: true },
  ];
  const giftCard: GiftCard = {
    id: 'gc-1',
    storeId: 's-1',
    tenantId: 't-1',
    code: 'GIFT-50',
    recipientEmail: 'a@b.com',
    initialBalance: 50,
    currentBalance: 50,
    currency: 'USD',
    active: true,
    transactions: [],
    createdAt: '2026-01-01T00:00:00Z',
  };

  // 1 lamp ($200) -> 15% off = $30 discount -> $170 subtotal -> $15 shipping -> 10% tax on $170 = $17 -> $202 - $50 gift card = $152
  const quote = calculateCheckoutTotals({
    items: [{ product: sampleProduct, quantity: 1 }],
    country: 'US',
    region: 'CA',
    shippingMethodId: 'm-1',
    couponCode: 'WELCOME15',
    giftCard,
    discounts,
    shippingZones: zones,
    taxRules,
    taxInclusivePricing: false,
  });

  assert.equal(quote.subtotal, 200);
  assert.equal(quote.discountTotal, 30);
  assert.equal(quote.shippingTotal, 15);
  assert.equal(quote.taxTotal, 17);
  assert.equal(quote.giftCardRedeemed, 50);
  assert.equal(quote.total, 152);
});

test('PhonePe X-VERIFY and Paytm HMAC-SHA256 checksums sign and reject tampered payloads', () => {
  const payloadBase64 = Buffer.from(JSON.stringify({ merchantId: 'TESTMID', amount: 150000 })).toString('base64');
  const xVerify = generatePhonePeXVerify(payloadBase64, '', 'super-secret-salt', '1');
  assert.equal(verifyPhonePeXVerify(payloadBase64, xVerify, 'super-secret-salt', '1'), true);
  assert.equal(verifyPhonePeXVerify(payloadBase64, `${xVerify.slice(0, -2)}99`, 'super-secret-salt', '1'), false);

  const paytmParams = { MID: 'PAYTMMID', ORDER_ID: 'ECB-1001', TXN_AMOUNT: '1500.00', CURRENCY: 'INR' };
  const checksum = generatePaytmChecksum(paytmParams, 'paytm-secret-key');
  assert.equal(verifyPaytmChecksum(paytmParams, checksum, 'paytm-secret-key'), true);
  assert.equal(verifyPaytmChecksum({ ...paytmParams, TXN_AMOUNT: '1.00' }, checksum, 'paytm-secret-key'), false);
});

test('theme catalog exposes 100 unique storefront themes covering all 16 hero layouts, 12 card variants, Indic/Continental/Traditional/Modern presets, and WCAG AA contrast', () => {
  assert.equal(ALL_THEMES.length, 100, `Expected 100+ themes, got ${ALL_THEMES.length}`);
  assert.equal(new Set(VALID_THEME_IDS).size, 100, 'Duplicate theme IDs detected');
  assert.equal(new Set(ALL_THEMES.map((t) => t.name)).size, 100, 'Duplicate theme names detected');

  // Verify all 10 new Automotive & Accessories themes exist with diverse layouts, cards, and light/dark variety
  const newAutoIds = [
    'ev-mobility',
    'supercar-carbon',
    'offroad-overland',
    'oem-parts-hub',
    'car-detailing',
    'classic-heritage-motors',
    'moto-rider-gear',
    'wheel-tire-pro',
    'fleet-commercial-parts',
    'car-audio-tech',
  ] as const;
  const newAutoThemes = newAutoIds.map((id) => ALL_THEMES.find((t) => t.id === id));
  assert.ok(newAutoThemes.every((t) => t && t.industryGroup === 'Automotive & Accessories'), 'All 10 new automotive themes must belong to Automotive & Accessories');
  assert.equal(new Set(newAutoThemes.map((t) => t!.heroLayout)).size, 10, 'Expected 10 distinct hero layouts across the 10 new automotive themes');
  assert.equal(new Set(newAutoThemes.map((t) => t!.cardVariant)).size, 10, 'Expected 10 distinct card variants across the 10 new automotive themes');
  assert.ok(newAutoThemes.filter((t) => t!.isDark).length >= 4, 'Expected both dark and light automotive themes');
  assert.ok(newAutoThemes.filter((t) => !t!.isDark).length >= 6, 'Expected both light and dark automotive themes');

  // Verify every single hero layout (16) and card variant (12) and header style (3) is exercised
  const usedHeroLayouts = new Set(ALL_THEMES.map((t) => t.heroLayout));
  const usedCardVariants = new Set(ALL_THEMES.map((t) => t.cardVariant));
  const usedHeaderStyles = new Set(ALL_THEMES.map((t) => t.headerStyle));
  for (const layout of THEME_HERO_LAYOUTS) {
    assert.ok(usedHeroLayouts.has(layout), `Hero layout "${layout}" is unused across themes`);
  }
  for (const variant of THEME_CARD_VARIANTS) {
    assert.ok(usedCardVariants.has(variant), `Card variant "${variant}" is unused across themes`);
  }
  for (const hs of ['centered', 'split', 'compact'] as const) {
    assert.ok(usedHeaderStyles.has(hs), `Header style "${hs}" is unused across themes`);
  }

  // Verify light + dark mix
  const darkCount = ALL_THEMES.filter((t) => t.isDark).length;
  const lightCount = ALL_THEMES.filter((t) => !t.isDark).length;
  assert.ok(darkCount >= 22, `Expected rich dark theme selection (>= 22), got ${darkCount}`);
  assert.ok(lightCount >= 60, `Expected rich light theme selection (>= 60), got ${lightCount}`);

  // Verify every single theme has valid hex colors, WCAG 2.2 AA contrast >= 4.5:1, and builds a valid preset
  const hexRe = /^#[0-9A-Fa-f]{6}$/;
  for (const theme of ALL_THEMES) {
    for (const [label, hex] of [
      ['bgHex', theme.bgHex],
      ['surfaceHex', theme.surfaceHex],
      ['textHex', theme.textHex],
      ['primaryHex', theme.primaryHex],
      ['accentHex', theme.accentHex],
    ] as const) {
      assert.match(hex, hexRe, `Theme "${theme.id}" has invalid ${label}: ${hex}`);
    }

    const bgTextRatio = getContrastRatio(theme.bgHex, theme.textHex);
    assert.ok(
      bgTextRatio >= 4.5,
      `Theme "${theme.id}" fails WCAG AA bg/text contrast: ${bgTextRatio.toFixed(2)}:1 (${theme.bgHex} vs ${theme.textHex})`,
    );

    const surfaceTextRatio = getContrastRatio(theme.surfaceHex, theme.textHex);
    assert.ok(
      surfaceTextRatio >= 4.5,
      `Theme "${theme.id}" fails WCAG AA surface/text contrast: ${surfaceTextRatio.toFixed(2)}:1 (${theme.surfaceHex} vs ${theme.textHex})`,
    );

    const primaryFg = getContrastTextColor(theme.primaryHex);
    const primaryBtnRatio = getContrastRatio(theme.primaryHex, primaryFg);
    assert.ok(
      primaryBtnRatio >= 4.5,
      `Theme "${theme.id}" primary button contrast too low: ${primaryBtnRatio.toFixed(2)}:1 (${theme.primaryHex} vs ${primaryFg})`,
    );

    const accentFg = getContrastTextColor(theme.accentHex);
    const accentBtnRatio = getContrastRatio(theme.accentHex, accentFg);
    assert.ok(
      accentBtnRatio >= 4.5,
      `Theme "${theme.id}" accent button contrast too low: ${accentBtnRatio.toFixed(2)}:1 (${theme.accentHex} vs ${accentFg})`,
    );

    const preset = buildThemePreset('store_test', 'tenant_test', theme.id, 'Test Store');
    assert.equal(preset.themeId, theme.id);
    assert.equal(preset.primaryColor, theme.primaryHex);
    assert.equal(preset.accentColor, theme.accentHex);
    assert.ok(preset.sections.length >= 5, `Preset for "${theme.id}" missing default sections`);
  }
});

test('automation rule evaluator checks conditions accurately', () => {
  const rule: AutomationRule = {
    id: 'r-1',
    storeId: 's-1',
    tenantId: 't-1',
    name: 'VIP High Value Order',
    trigger: 'order.created',
    conditionField: 'total',
    conditionOperator: 'gte',
    conditionValue: '250',
    actionType: 'tag_customer',
    actionConfig: 'vip',
    active: true,
    runCount: 0,
  };
  assert.equal(evaluateAutomationRule(rule, { total: 300 }), true);
  assert.equal(evaluateAutomationRule(rule, { total: 120 }), false);
});

test('analytics computes real revenue, AOV, and repeat customer rate from orders', () => {
  const orders: Order[] = [
    {
      id: 'o-1',
      storeId: 's-1',
      tenantId: 't-1',
      orderNumber: 'ECB-1001',
      channel: 'storefront',
      customerName: 'Elena Vance',
      customerEmail: 'elena@example.com',
      currency: 'USD',
      exchangeRateToBase: 1,
      status: 'delivered',
      paymentStatus: 'paid',
      fulfillmentStatus: 'fulfilled',
      paymentProvider: 'stripe',
      items: [{ productId: 'p-1', title: 'Lamp', sku: 'AL-LAMP-01', quantity: 1, unitPrice: 200, lineTotal: 200 }],
      subtotal: 200,
      discountTotal: 0,
      giftCardRedeemed: 0,
      shippingTotal: 0,
      shippingMethod: 'Free',
      taxTotal: 20,
      total: 220,
      refundedTotal: 0,
      shippingAddress: { line1: '1 Main', city: 'SF', region: 'CA', postalCode: '94107', country: 'US' },
      notes: '',
      internalComments: [],
      history: [],
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
    },
    {
      id: 'o-2',
      storeId: 's-1',
      tenantId: 't-1',
      orderNumber: 'ECB-1002',
      channel: 'pos',
      customerName: 'Elena Vance',
      customerEmail: 'elena@example.com',
      currency: 'USD',
      exchangeRateToBase: 1,
      status: 'confirmed',
      paymentStatus: 'paid',
      fulfillmentStatus: 'fulfilled',
      paymentProvider: 'pos_card',
      items: [{ productId: 'p-1', title: 'Lamp', sku: 'AL-LAMP-01', quantity: 2, unitPrice: 180, lineTotal: 360 }],
      subtotal: 360,
      discountTotal: 0,
      giftCardRedeemed: 0,
      shippingTotal: 0,
      shippingMethod: 'In-Store Pickup',
      taxTotal: 36,
      total: 396,
      refundedTotal: 20,
      shippingAddress: { line1: 'In-Store', city: 'SF', region: 'CA', postalCode: '94107', country: 'US' },
      notes: '',
      internalComments: [],
      history: [],
      createdAt: '2026-12-02T10:00:00Z',
      updatedAt: '2026-12-02T10:00:00Z',
    },
  ];
  const analytics = computeStoreAnalytics(orders, [sampleProduct], { 'c-1': 'Lighting' });
  assert.equal(analytics.orderCount, 2);
  assert.equal(analytics.totalRevenue, 616);
  assert.equal(analytics.netRevenue, 596);
  assert.equal(analytics.averageOrderValue, 308);
  assert.equal(analytics.repeatPurchaseRate, 100);
});

test('security helpers block javascript URLs and private SSRF hosts', () => {
  assert.equal(sanitizeUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeUrl('https://storevize.shop/item'), 'https://storevize.shop/item');
  assert.equal(isPrivateOrLocalHostname('127.0.0.1'), true);
  assert.equal(isPrivateOrLocalHostname('169.254.169.254'), true);
  assert.equal(isPrivateOrLocalHostname('webhooks.partner.example'), false);
});

test('computeRelativeExchangeRate and sorted markets catalog handle Indian languages & currencies', () => {
  const rates = [
    { code: 'USD', symbol: '$', name: 'US Dollar', rateFromBase: 1, updatedAt: '', source: 'manual' as const },
    { code: 'INR', symbol: '₹', name: 'Indian Rupee', rateFromBase: 83.5, updatedAt: '', source: 'manual' as const },
    { code: 'EUR', symbol: '€', name: 'Euro', rateFromBase: 0.92, updatedAt: '', source: 'manual' as const },
  ];
  assert.equal(computeRelativeExchangeRate('INR', 'INR', rates), 1);
  assert.equal(computeRelativeExchangeRate('USD', 'INR', rates), 83.5);
  assert.equal(computeRelativeExchangeRate('INR', 'USD', rates), Number((1 / 83.5).toFixed(6)));
  assert.equal(computeRelativeExchangeRate('INR', 'EUR', rates), Number((0.92 / 83.5).toFixed(6)));

  assert.ok(INDIAN_LOCALE_CODES.length >= 23);
  const locales = getCountryAndMajorLocales('IN', ['hi-IN', 'ta-IN', 'en-IN', 'bn-IN']);
  assert.deepEqual(
    locales.map((l) => l.code),
    ['bn-IN', 'en-IN', 'hi-IN', 'ta-IN'],
  );
  const currencies = getCountryAndMajorCurrencies('IN', ['USD', 'INR', 'EUR', 'AED']);
  assert.deepEqual(
    currencies.map((c) => c.code),
    ['AED', 'EUR', 'INR', 'USD'],
  );
});

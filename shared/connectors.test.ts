import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ALL_CONNECTORS,
  CONNECTOR_MAP,
  LOGISTICS_CONNECTORS,
  MARKETPLACE_CONNECTORS,
  VALID_CONNECTOR_PROVIDERS,
  VALID_LOGISTICS_PROVIDERS,
  VALID_MARKETPLACE_PROVIDERS,
  buildCarrierBookingPayload,
  buildMarketplaceProductPayload,
  calculateCarrierQuotes,
  calculateVolumetricWeightKg,
  classifyShippingZone,
  computeChannelPrice,
  computeMarketplaceSettlement,
  generateExternalListingId,
  generateMarketplaceCatalogFeedCsv,
  generateProviderAwb,
  getNextTrackingMilestone,
  isAllowedConnectorHost,
} from './connector-catalog';
import type { LogisticsShipmentRecord, Order, Product } from './types';

const SAMPLE_PRODUCT: Product = {
  id: 'prod_test_1',
  storeId: 'store_1',
  tenantId: 'tenant_1',
  title: '=CMD|"/C calc"!A0 Ceramic Lamp',
  slug: 'ceramic-lamp',
  sku: 'LAMP-CER-01',
  barcode: '8901234567890',
  description: 'Handcrafted ceramic table lamp with warm brass finish.',
  type: 'physical',
  status: 'active',
  price: 100,
  compareAtPrice: 125,
  costPrice: 45,
  stock: 25,
  reservedStock: 0,
  lowStockThreshold: 5,
  weightKg: 1.2,
  dimensionsCm: '24x18x12',
  images: ['https://example.com/lamp.jpg'],
  categoryId: 'cat_lighting',
  tags: ['lighting', 'decor'],
  variants: [],
  attributes: {},
  customFields: {},
  volumeTiers: [],
  bundleItems: [],
  seoTitle: 'Ceramic Lamp',
  seoDescription: 'Ceramic lamp',
  taxable: true,
  hsnCode: '940520',
  rating: 4.8,
  reviewCount: 12,
  translations: {},
  featured: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

describe('StoreVize Connector Catalog & Pure Engines (22 Providers)', () => {
  it('registers all 22 unique connectors (12 marketplaces + 10 logistics)', () => {
    assert.equal(ALL_CONNECTORS.length, 22);
    assert.equal(MARKETPLACE_CONNECTORS.length, 12);
    assert.equal(LOGISTICS_CONNECTORS.length, 10);
    assert.equal(new Set(VALID_CONNECTOR_PROVIDERS).size, 22);

    const requiredMarketplaces = [
      'amazon',
      'flipkart',
      'snapdeal',
      'myntra',
      'nykaa',
      'nykaa_fashion',
      'indiamart',
      'ebay',
      'meesho',
      'jiomart',
      'walmart',
      'etsy',
    ];
    for (const id of requiredMarketplaces) {
      assert.ok(VALID_MARKETPLACE_PROVIDERS.includes(id as (typeof VALID_MARKETPLACE_PROVIDERS)[number]), `Missing ${id}`);
      assert.ok(CONNECTOR_MAP[id as keyof typeof CONNECTOR_MAP], `Missing map entry for ${id}`);
    }

    const requiredLogistics = [
      'shiprocket',
      'delhivery',
      'dhl',
      'bluedart',
      'fedex',
      'xpressbees',
      'shadowfax',
      'india_post',
      'dtdc',
      'ecom_express',
    ];
    for (const id of requiredLogistics) {
      assert.ok(VALID_LOGISTICS_PROVIDERS.includes(id as (typeof VALID_LOGISTICS_PROVIDERS)[number]), `Missing ${id}`);
      assert.ok(CONNECTOR_MAP[id as keyof typeof CONNECTOR_MAP], `Missing map entry for ${id}`);
    }
  });

  it('enforces strict HTTPS outbound host allowlisting against SSRF targets', () => {
    assert.equal(isAllowedConnectorHost('amazon', 'https://sellingpartnerapi-eu.amazon.com/orders/v0/orders'), true);
    assert.equal(isAllowedConnectorHost('shiprocket', 'https://apiv2.shiprocket.in/v1/external/orders'), true);
    assert.equal(isAllowedConnectorHost('delhivery', 'https://track.delhivery.com/api/v1/packages/json/'), true);

    // Must block insecure http, localhost, cloud metadata, and unapproved domains
    assert.equal(isAllowedConnectorHost('amazon', 'http://sellingpartnerapi-eu.amazon.com/orders'), false);
    assert.equal(isAllowedConnectorHost('amazon', 'https://127.0.0.1/admin'), false);
    assert.equal(isAllowedConnectorHost('amazon', 'https://169.254.169.254/latest/meta-data/'), false);
    assert.equal(isAllowedConnectorHost('amazon', 'https://evil-attacker.example.com/steal'), false);
    assert.equal(isAllowedConnectorHost('delhivery', 'https://sellingpartnerapi-eu.amazon.com/cross-provider'), false);
    assert.equal(isAllowedConnectorHost('dhl', 'not-a-valid-url'), false);
  });

  it('computes volumetric weight, zone classification, and multi-carrier quotes accurately', () => {
    assert.equal(calculateVolumetricWeightKg(50, 40, 25), 10);
    assert.equal(classifyShippingZone('560001', '560034', 'IN'), 'intra_city');
    assert.equal(classifyShippingZone('560001', '400001', 'IN'), 'metro');
    assert.equal(classifyShippingZone('560001', '302001', 'IN'), 'national');
    assert.equal(classifyShippingZone('560001', '795001', 'IN'), 'remote_rural');
    assert.equal(classifyShippingZone('560001', '10001', 'US'), 'international');

    // Domestic COD: DHL & FedEx must report unserviceable for COD, domestic carriers must succeed
    const codQuotes = calculateCarrierQuotes({
      originPincode: '560001',
      destinationPincode: '400001',
      destinationCountry: 'IN',
      deadWeightKg: 0.5,
      lengthCm: 30,
      breadthCm: 25,
      heightCm: 20, // Volumetric = 3.0 kg > 0.5 kg dead weight
      paymentMode: 'cod',
      declaredValue: 2500,
    });
    assert.ok(codQuotes.length >= 10, `Expected at least 10 quotes, got ${codQuotes.length}`);
    assert.equal(new Set(codQuotes.map((q) => q.provider)).size, 10);
    const dhlCod = codQuotes.find((q) => q.provider === 'dhl');
    const fedexCod = codQuotes.find((q) => q.provider === 'fedex');
    assert.equal(dhlCod?.serviceable, false);
    assert.equal(fedexCod?.serviceable, false);

    const serviceableDomestic = codQuotes.filter((q) => q.serviceable);
    assert.ok(serviceableDomestic.length >= 8);
    assert.equal(serviceableDomestic[0].chargeableWeightKg, 3);
    assert.ok(serviceableDomestic.some((q) => q.badges.includes('Cheapest')));
    assert.ok(serviceableDomestic.some((q) => q.badges.includes('Fastest')));
    assert.ok(serviceableDomestic.some((q) => q.badges.includes('Recommended')));

    // International Prepaid: DHL, FedEx, Shiprocket, India Post must be serviceable; domestic-only carriers unavailable
    const intlQuotes = calculateCarrierQuotes({
      originPincode: '560001',
      destinationPincode: '10001',
      destinationCountry: 'US',
      deadWeightKg: 1.5,
      lengthCm: 20,
      breadthCm: 15,
      heightCm: 10,
      paymentMode: 'prepaid',
      declaredValue: 12000,
    });
    const intlServiceable = intlQuotes.filter((q) => q.serviceable).map((q) => q.provider);
    assert.ok(intlServiceable.includes('dhl'));
    assert.ok(intlServiceable.includes('fedex'));
    assert.ok(intlServiceable.includes('shiprocket'));
    assert.ok(intlServiceable.includes('india_post'));
    assert.ok(!intlServiceable.includes('shadowfax'));
  });

  it('builds native marketplace payloads, formula-safe CSV feeds, and accurate settlement math', () => {
    assert.equal(computeChannelPrice(100, 10, 84.5), 9295);

    for (const provider of VALID_MARKETPLACE_PROVIDERS) {
      const extId = generateExternalListingId(provider, SAMPLE_PRODUCT.sku);
      assert.ok(extId.length >= 6);
      const payload = buildMarketplaceProductPayload(provider, SAMPLE_PRODUCT, extId, 8872.5, 20, CONNECTOR_MAP[provider].currency);
      assert.ok(payload && typeof payload === 'object');
    }

    const csv = generateMarketplaceCatalogFeedCsv('amazon', [SAMPLE_PRODUCT], 5, 84.5);
    const lines = csv.split('\n');
    assert.equal(lines.length, 2);
    // Formula neutralization must prefix '=' with a single quote inside CSV cell
    assert.ok(lines[1].includes("'=CMD"), 'CSV feed must neutralize spreadsheet formula injection');

    const mockOrders: Order[] = [
      {
        id: 'ord_1',
        storeId: 'store_1',
        tenantId: 'tenant_1',
        orderNumber: 'MKT-AMZ-1001',
        channel: 'marketplace',
        marketplaceProvider: 'amazon',
        externalOrderId: 'AMZ-1234',
        customerName: 'Aarav',
        customerEmail: 'aarav@example.com',
        currency: 'INR',
        exchangeRateToBase: 84.5,
        status: 'confirmed',
        paymentStatus: 'paid',
        fulfillmentStatus: 'unfulfilled',
        paymentProvider: 'phonepe',
        items: [],
        subtotal: 1000,
        discountTotal: 0,
        giftCardRedeemed: 0,
        shippingTotal: 0,
        shippingMethod: 'Amazon Easy Ship',
        taxTotal: 180,
        total: 1000,
        refundedTotal: 0,
        shippingAddress: { line1: '1 Main', city: 'BLR', region: 'KA', postalCode: '560001', country: 'IN' },
        notes: 'Amazon marketplace test order',
        internalComments: [],
        history: [],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];
    const settlement = computeMarketplaceSettlement('amazon', mockOrders);
    assert.equal(settlement.orderCount, 1);
    assert.equal(settlement.grossSales, 1000);
    assert.equal(settlement.commissionFee, 115); // 11.5%
    assert.equal(settlement.tcsGstWithheld, 10); // 1% Indian GST TCS
    assert.equal(settlement.netPayable, 1000 - 115 - settlement.closingAndShippingFees - 10);
  });

  it('generates provider-formatted AWBs, native carrier booking payloads, and tracks milestone state machine', () => {
    const ipAwb = generateProviderAwb('india_post', 'a1b2c3d4e5');
    assert.match(ipAwb, /^EE\d{9}IN$/);

    const sampleShipment: LogisticsShipmentRecord = {
      id: 'shp_1',
      storeId: 'store_1',
      tenantId: 'tenant_1',
      orderId: 'ord_1',
      orderNumber: 'ORD-1001',
      provider: 'delhivery',
      courierPartnerName: 'Delhivery Surface',
      direction: 'forward',
      serviceType: 'surface',
      awbNumber: 'DLV1234567890',
      externalShipmentId: 'DLV-SHP-123',
      routingCode: 'IN/400/SUR',
      status: 'manifested',
      originPincode: '560001',
      destinationPincode: '400001',
      destinationCountry: 'IN',
      recipientName: 'Priya Sharma',
      recipientPhone: '+91-9876543210',
      recipientAddress: '12 Linking Rd, Mumbai 400001',
      deadWeightKg: 0.8,
      dimensionsCm: { length: 24, breadth: 18, height: 12 },
      chargeableWeightKg: 1.04,
      paymentMode: 'cod',
      codAmount: 1999,
      declaredValue: 1999,
      shippingCost: 112.5,
      currency: 'INR',
      estimatedDays: '2–4 business days',
      ndrAttempts: 0,
      events: [],
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    for (const provider of VALID_LOGISTICS_PROVIDERS) {
      const awb = generateProviderAwb(provider, '1a2b3c4d5e');
      assert.ok(awb.length >= 8);
      const { provider: _p, ...bookingFields } = sampleShipment;
      const payload = buildCarrierBookingPayload(provider, { ...bookingFields, awbNumber: awb });
      assert.ok(payload && typeof payload === 'object');
    }

    let status: LogisticsShipmentRecord['status'] = 'manifested';
    const visited: string[] = [status];
    while (true) {
      const next = getNextTrackingMilestone(status);
      if (!next) break;
      status = next.status;
      visited.push(status);
    }
    assert.deepEqual(visited, [
      'manifested',
      'pickup_scheduled',
      'picked_up',
      'in_transit',
      'out_for_delivery',
      'delivered',
    ]);
  });
});

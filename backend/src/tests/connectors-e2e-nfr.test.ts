import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import {
  VALID_LOGISTICS_PROVIDERS,
  VALID_MARKETPLACE_PROVIDERS,
} from '../../../shared/connector-catalog';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000/api/v1';

async function api(path: string, init: RequestInit = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, text };
}

async function loginDemo(tenant: 'alder' | 'solstice') {
  const res = await api('/auth/demo', {
    method: 'POST',
    body: JSON.stringify({ tenant }),
  });
  assert.equal(res.status, 201, `Demo login for ${tenant} should succeed`);
  return res.json as {
    token: string;
    user: { id: string; tenantId: string };
    stores: { id: string; slug: string }[];
  };
}

describe('StoreVize 22 Marketplace & Logistics Connectors — E2E & NFR Suite', () => {
  it('enforces multi-tenant isolation (403) and strict input/live-secret validation (400)', async () => {
    const alder = await loginDemo('alder');
    const solstice = await loginDemo('solstice');
    const alderStoreId = alder.stores[0].id;
    const solsticeHeaders = { Authorization: `Bearer ${solstice.token}` };
    const alderHeaders = { Authorization: `Bearer ${alder.token}` };

    // Cross-tenant access must return 403
    const crossGet = await api(`/stores/${alderStoreId}/connectors`, { headers: solsticeHeaders });
    assert.equal(crossGet.status, 403);

    const crossPatch = await api(`/stores/${alderStoreId}/connectors/amazon`, {
      method: 'PATCH',
      headers: solsticeHeaders,
      body: JSON.stringify({ enabled: true }),
    });
    assert.equal(crossPatch.status, 403);

    const crossPush = await api(`/stores/${alderStoreId}/connectors/marketplaces/flipkart/push-catalog`, {
      method: 'POST',
      headers: solsticeHeaders,
    });
    assert.equal(crossPush.status, 403);

    // Unknown provider -> 400
    const badProvider = await api(`/stores/${alderStoreId}/connectors/nonexistent_provider/health`, {
      method: 'POST',
      headers: alderHeaders,
    });
    assert.equal(badProvider.status, 400);

    // Switching to Live without server env vars -> 400
    const liveWithoutEnv = await api(`/stores/${alderStoreId}/connectors/amazon`, {
      method: 'PATCH',
      headers: alderHeaders,
      body: JSON.stringify({ mode: 'live' }),
    });
    assert.equal(liveWithoutEnv.status, 400);

    // Invalid destination pincode -> 400
    const badPin = await api(`/stores/${alderStoreId}/connectors/logistics/rates`, {
      method: 'POST',
      headers: alderHeaders,
      body: JSON.stringify({ originPincode: '560001', destinationPincode: '!!' }),
    });
    assert.equal(badPin.status, 400);

    // Cross-tenant warehouseId binding -> 400
    const foreignWh = await api(`/stores/${alderStoreId}/connectors/shiprocket`, {
      method: 'PATCH',
      headers: alderHeaders,
      body: JSON.stringify({ warehouseId: 'wh_foreign_tenant_999' }),
    });
    assert.equal(foreignWh.status, 400);

    // Invalid email on order pull -> 400
    const badEmailPull = await api(`/stores/${alderStoreId}/connectors/marketplaces/amazon/pull-orders`, {
      method: 'POST',
      headers: alderHeaders,
      body: JSON.stringify({ buyerEmail: 'not-a-valid-email' }),
    });
    assert.equal(badEmailPull.status, 400);
  });

  it('exercises all 12 marketplaces end-to-end: health, catalog push, stock sync, SKU map, CSV feed, order/B2B pull & idempotency', async () => {
    const alder = await loginDemo('alder');
    const storeId = alder.stores[0].id;
    const headers = { Authorization: `Bearer ${alder.token}` };

    const listRes = await api(`/stores/${storeId}/connectors`, { headers });
    assert.equal(listRes.status, 200);
    const summary = listRes.json?.summary as {
      totalConnectors: number;
      marketplaceCount: number;
      logisticsCount: number;
    };
    assert.equal(summary.totalConnectors, 22);
    assert.equal(summary.marketplaceCount, 12);
    assert.equal(summary.logisticsCount, 10);

    // Verify all 12 marketplaces: health check, push catalog, sync inventory, CSV feed
    for (const provider of VALID_MARKETPLACE_PROVIDERS) {
      const health = await api(`/stores/${storeId}/connectors/${provider}/health`, {
        method: 'POST',
        headers,
      });
      assert.equal(health.status, 201, `Health check failed for ${provider}`);
      assert.equal(health.json?.ok, true);

      const push = await api(`/stores/${storeId}/connectors/marketplaces/${provider}/push-catalog`, {
        method: 'POST',
        headers,
      });
      assert.equal(push.status, 201, `Catalog push failed for ${provider}`);
      assert.ok(Number(push.json?.pushed) > 0, `Expected pushed > 0 for ${provider}`);

      const inv = await api(`/stores/${storeId}/connectors/marketplaces/${provider}/sync-inventory`, {
        method: 'POST',
        headers,
      });
      assert.equal(inv.status, 201, `Inventory sync failed for ${provider}`);
      assert.ok(Number(inv.json?.updated) > 0);

      const feed = await api(`/stores/${storeId}/connectors/marketplaces/${provider}/feed`, { headers });
      assert.equal(feed.status, 200, `CSV feed export failed for ${provider}`);
      assert.ok(typeof feed.json?.csv === 'string' && (feed.json.csv as string).includes('\n'));
    }

    // SKU Mapping upsert on Amazon
    const catRes = await api(`/stores/${storeId}/catalog/products`, { headers });
    const products = (catRes.json?.products as { id: string; stock: number }[]) || [];
    assert.ok(products.length > 0);
    const targetProd = products[0];

    const mapRes = await api(`/stores/${storeId}/connectors/marketplaces/amazon/mappings`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        productId: targetProd.id,
        externalListingId: 'B09STOREVIZE99',
        channelPrice: 12999,
        allocatedStock: 18,
      }),
    });
    assert.equal(mapRes.status, 200);
    assert.equal((mapRes.json?.mapping as { externalListingId: string }).externalListingId, 'B09STOREVIZE99');

    // Pull standard order from Flipkart & verify idempotent deduplication on externalOrderId
    const extOrderId = `FK-TEST-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const pull1 = await api(`/stores/${storeId}/connectors/marketplaces/flipkart/pull-orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ externalOrderId: extOrderId, quantity: 1 }),
    });
    assert.equal(pull1.status, 201);
    assert.equal(pull1.json?.kind, 'order');
    assert.equal(pull1.json?.deduplicated, false);

    const pull2 = await api(`/stores/${storeId}/connectors/marketplaces/flipkart/pull-orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ externalOrderId: extOrderId, quantity: 1 }),
    });
    assert.equal(pull2.status, 201);
    assert.equal(pull2.json?.deduplicated, true);

    // Pull IndiaMART B2B BuyLead into B2B Quotes
    const imLeadId = `IM-TEST-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const imPull = await api(`/stores/${storeId}/connectors/marketplaces/indiamart/pull-orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ externalOrderId: imLeadId, buyerName: 'Bharat Components Pvt Ltd' }),
    });
    assert.equal(imPull.status, 201);
    assert.equal(imPull.json?.kind, 'b2b_lead');
    assert.equal((imPull.json?.quote as { quoteNumber: string }).quoteNumber, imLeadId);
  });

  it('exercises all 10 logistics providers: rate calc, idempotent AWB booking, pickup, manifest, tracking, NDR/RTO, COD UTR & cancel', async () => {
    const alder = await loginDemo('alder');
    const storeId = alder.stores[0].id;
    const headers = { Authorization: `Bearer ${alder.token}` };

    const dash = await api(`/stores/${storeId}/connectors`, { headers });
    const orders = (dash.json?.shippableOrders as { id: string }[]) || [];
    assert.ok(orders.length > 0, 'Store must have at least one shippable order');
    const orderId = orders[0].id;

    // Health check all 10 logistics connectors
    for (const provider of VALID_LOGISTICS_PROVIDERS) {
      const h = await api(`/stores/${storeId}/connectors/${provider}/health`, { method: 'POST', headers });
      assert.equal(h.status, 201, `Health check failed for ${provider}`);
      assert.equal(h.json?.ok, true);
    }

    // Compare domestic & international carrier rates
    const domRates = await api(`/stores/${storeId}/connectors/logistics/rates`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        originPincode: '560001',
        destinationPincode: '400001',
        destinationCountry: 'IN',
        deadWeightKg: 0.8,
        lengthCm: 24,
        breadthCm: 18,
        heightCm: 12,
        paymentMode: 'cod',
        declaredValue: 2400,
      }),
    });
    assert.equal(domRates.status, 201);
    const domQuotes = (domRates.json?.quotes as { provider: string }[]) || [];
    assert.ok(domQuotes.length >= 10);
    assert.equal(new Set(domQuotes.map((q) => q.provider)).size, 10);

    // Reject COD on DHL & reverse QC on India Post
    const badDhlCod = await api(`/stores/${storeId}/connectors/logistics/shipments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        orderId,
        provider: 'dhl',
        paymentMode: 'cod',
        destinationPincode: '400001',
        destinationCountry: 'IN',
      }),
    });
    assert.equal(badDhlCod.status, 400);

    const badIpReverse = await api(`/stores/${storeId}/connectors/logistics/shipments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        orderId,
        provider: 'india_post',
        direction: 'reverse_qc',
        paymentMode: 'prepaid',
        destinationPincode: '400001',
        destinationCountry: 'IN',
      }),
    });
    assert.equal(badIpReverse.status, 400);

    // Idempotent COD AWB Booking via Shiprocket
    const idemKey = `e2e_awb_${crypto.randomUUID()}`;
    const book1 = await api(`/stores/${storeId}/connectors/logistics/shipments`, {
      method: 'POST',
      headers: { ...headers, 'Idempotency-Key': idemKey },
      body: JSON.stringify({
        orderId,
        provider: 'shiprocket',
        paymentMode: 'cod',
        originPincode: '560001',
        destinationPincode: '400001',
        destinationCountry: 'IN',
        deadWeightKg: 1.0,
      }),
    });
    assert.equal(book1.status, 201);
    assert.equal(book1.json?.idempotencyReplayed, false);
    const shp1 = book1.json?.shipment as { id: string; awbNumber: string; status: string };
    assert.ok(shp1.awbNumber);

    const book2 = await api(`/stores/${storeId}/connectors/logistics/shipments`, {
      method: 'POST',
      headers: { ...headers, 'Idempotency-Key': idemKey },
      body: JSON.stringify({
        orderId,
        provider: 'shiprocket',
        paymentMode: 'cod',
        originPincode: '560001',
        destinationPincode: '400001',
        destinationCountry: 'IN',
        deadWeightKg: 1.0,
      }),
    });
    assert.equal(book2.status, 201);
    assert.equal(book2.json?.idempotencyReplayed, true);
    assert.equal((book2.json?.shipment as { awbNumber: string }).awbNumber, shp1.awbNumber);

    // Schedule pickup + generate batch manifest
    const pickupRes = await api(`/stores/${storeId}/connectors/logistics/shipments/${shp1.id}/schedule-pickup`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
    assert.equal(pickupRes.status, 201);
    assert.equal((pickupRes.json?.shipment as { status: string }).status, 'pickup_scheduled');

    const manifestRes = await api(`/stores/${storeId}/connectors/logistics/manifests`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ provider: 'shiprocket', shipmentIds: [shp1.id] }),
    });
    assert.equal(manifestRes.status, 201);
    assert.ok((manifestRes.json?.manifest as { manifestNumber: string }).manifestNumber.startsWith('MNF-'));

    // Advance tracking to delivered & settle COD UTR
    for (let i = 0; i < 4; i++) {
      const trk = await api(`/stores/${storeId}/connectors/logistics/shipments/${shp1.id}/track`, {
        method: 'POST',
        headers,
      });
      assert.equal(trk.status, 201);
    }
    const postDash = await api(`/stores/${storeId}/connectors`, { headers });
    const codList = (postDash.json?.codRemittances as { id: string; shipmentId: string; status: string }[]) || [];
    const codRec = codList.find((c) => c.shipmentId === shp1.id);
    assert.ok(codRec, 'COD remittance record must exist for COD shipment');
    assert.equal(codRec.status, 'ready_for_remittance');

    const settleRes = await api(`/stores/${storeId}/connectors/logistics/cod/${codRec.id}/settle`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
    assert.equal(settleRes.status, 201);
    assert.equal((settleRes.json?.remittance as { status: string }).status, 'remitted');

    // NDR flow on a Delhivery shipment + pre-pickup cancellation on Blue Dart
    const delhiveryBook = await api(`/stores/${storeId}/connectors/logistics/shipments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        orderId,
        provider: 'delhivery',
        paymentMode: 'prepaid',
        destinationPincode: '110001',
        destinationCountry: 'IN',
      }),
    });
    assert.equal(delhiveryBook.status, 201);
    const dlvId = (delhiveryBook.json?.shipment as { id: string }).id;

    const ndr1 = await api(`/stores/${storeId}/connectors/logistics/shipments/${dlvId}/ndr`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action: 'trigger_ndr', reason: 'Premises closed' }),
    });
    assert.equal(ndr1.status, 201);
    assert.equal((ndr1.json?.shipment as { status: string }).status, 'ndr_pending');

    const ndr2 = await api(`/stores/${storeId}/connectors/logistics/shipments/${dlvId}/ndr`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action: 'initiate_rto' }),
    });
    assert.equal(ndr2.status, 201);
    assert.equal((ndr2.json?.shipment as { status: string }).status, 'rto_initiated');

    const bdBook = await api(`/stores/${storeId}/connectors/logistics/shipments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        orderId,
        provider: 'bluedart',
        paymentMode: 'prepaid',
        destinationPincode: '600001',
        destinationCountry: 'IN',
      }),
    });
    assert.equal(bdBook.status, 201);
    const bdId = (bdBook.json?.shipment as { id: string }).id;

    const cancelRes = await api(`/stores/${storeId}/connectors/logistics/shipments/${bdId}/cancel`, {
      method: 'POST',
      headers,
    });
    assert.equal(cancelRes.status, 201);
    assert.equal((cancelRes.json?.shipment as { status: string }).status, 'cancelled');
  });

  it('verifies HMAC-SHA256 signed inbound webhooks, rejects forged signatures (401), and deduplicates replays', async () => {
    const alder = await loginDemo('alder');
    const storeId = alder.stores[0].id;
    const storeSlug = alder.stores[0].slug;
    const headers = { Authorization: `Bearer ${alder.token}` };

    // Book a fresh FedEx international shipment to target via webhook
    const dash = await api(`/stores/${storeId}/connectors`, { headers });
    const orderId = ((dash.json?.shippableOrders as { id: string }[]) || [])[0].id;
    const fedexBook = await api(`/stores/${storeId}/connectors/logistics/shipments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        orderId,
        provider: 'fedex',
        paymentMode: 'prepaid',
        destinationPincode: '10001',
        destinationCountry: 'US',
      }),
    });
    assert.equal(fedexBook.status, 201);
    const awb = (fedexBook.json?.shipment as { awbNumber: string }).awbNumber;

    // Missing or forged signature -> 401
    const missingSig = await api(`/webhooks/connectors/${storeSlug}/fedex`, {
      method: 'POST',
      body: JSON.stringify({ eventId: 'evt_forged_1', eventType: 'shipment.delivered', awbNumber: awb }),
    });
    assert.equal(missingSig.status, 401);

    const badSig = await api(`/webhooks/connectors/${storeSlug}/fedex`, {
      method: 'POST',
      headers: { 'X-StoreVize-Signature': 'sha256=deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef' },
      body: JSON.stringify({ eventId: 'evt_forged_2', eventType: 'shipment.delivered', awbNumber: awb }),
    });
    assert.equal(badSig.status, 401);

    // Generate genuine server-signed payload via merchant endpoint & deliver to public webhook receiver
    const sim = await api(`/stores/${storeId}/connectors/webhooks/simulate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ provider: 'fedex', eventType: 'shipment.in_transit', awbNumber: awb }),
    });
    assert.equal(sim.status, 201);
    const sig = String(sim.json?.signature);
    const payload = sim.json?.payload as Record<string, unknown>;

    const wh1 = await api(`/webhooks/connectors/${storeSlug}/fedex`, {
      method: 'POST',
      headers: { 'X-StoreVize-Signature': sig },
      body: JSON.stringify(payload),
    });
    assert.equal(wh1.status, 201);
    assert.equal(wh1.json?.ok, true);
    assert.equal(wh1.json?.shipmentUpdated, awb);
    assert.equal(wh1.json?.idempotencyReplayed, false);

    // Replaying exact same eventId must be deduplicated
    const wh2 = await api(`/webhooks/connectors/${storeSlug}/fedex`, {
      method: 'POST',
      headers: { 'X-StoreVize-Signature': sig },
      body: JSON.stringify(payload),
    });
    assert.equal(wh2.status, 201);
    assert.equal(wh2.json?.idempotencyReplayed, true);

    // Cross-provider webhook signed for DHL must NOT mutate a FedEx shipment AWB
    const dhlSim = await api(`/stores/${storeId}/connectors/webhooks/simulate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ provider: 'dhl', eventType: 'shipment.delivered', awbNumber: awb }),
    });
    assert.equal(dhlSim.status, 201);
    const crossProviderWh = await api(`/webhooks/connectors/${storeSlug}/dhl`, {
      method: 'POST',
      headers: { 'X-StoreVize-Signature': String(dhlSim.json?.signature) },
      body: JSON.stringify(dhlSim.json?.payload),
    });
    assert.equal(crossProviderWh.status, 201);
    assert.equal(crossProviderWh.json?.shipmentUpdated, undefined);
  });

  it('meets API latency NFR (p95 < 150ms) across connector list and multi-carrier rate computation', async () => {
    const alder = await loginDemo('alder');
    const storeId = alder.stores[0].id;
    const headers = { Authorization: `Bearer ${alder.token}` };

    const durations: number[] = [];
    for (let i = 0; i < 15; i++) {
      const t0 = performance.now();
      const res = await api(`/stores/${storeId}/connectors/logistics/rates`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          originPincode: '560001',
          destinationPincode: '400001',
          destinationCountry: 'IN',
          deadWeightKg: 0.8,
          lengthCm: 24,
          breadthCm: 18,
          heightCm: 12,
          paymentMode: 'prepaid',
          declaredValue: 2500,
        }),
      });
      durations.push(performance.now() - t0);
      assert.equal(res.status, 201);
    }
    durations.sort((a, b) => a - b);
    const p95 = durations[Math.floor(durations.length * 0.95)];
    assert.ok(p95 < 150, `Expected logistics rate comparison p95 < 150ms, got ${p95.toFixed(1)}ms`);
  });
});

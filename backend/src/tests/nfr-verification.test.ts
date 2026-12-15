import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import {
  generatePaytmChecksum,
  generatePhonePeXVerify,
  verifyPaytmChecksum,
  verifyPhonePeXVerify,
} from '../modules/storefront/payment-gateways.service';
import { redactSensitive, sanitizeCsvCell } from '../core/security/runtime-secret';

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
  const data = res.json as { token: string; user: { id: string; tenantId: string }; stores: { id: string; slug: string }[] };
  return data;
}

describe('StoreVize Comprehensive NFR Verification Suite', () => {
  it('Security headers, correlation X-Request-Id, and zero X-Powered-By leakage', async () => {
    const res = await api('/platform/health');
    assert.equal(res.status, 200);
    assert.ok(res.headers.get('x-request-id'), 'Missing X-Request-Id header');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.ok(res.headers.get('permissions-policy'), 'Missing Permissions-Policy header');
    assert.equal(res.headers.get('x-powered-by'), null, 'X-Powered-By header must be disabled');
    assert.ok(res.headers.get('x-ratelimit-limit'), 'Missing X-RateLimit-Limit header');
  });

  it('Observability probes (/health/live, /health/ready, /metrics Prometheus format)', async () => {
    const live = await api('/platform/health/live');
    assert.equal(live.status, 200);
    assert.equal(live.json?.status, 'alive');

    const ready = await api('/platform/health/ready');
    assert.equal(ready.status, 200);
    assert.equal(ready.json?.status, 'ready');

    const metrics = await api('/platform/metrics');
    assert.equal(metrics.status, 200);
    assert.ok(metrics.headers.get('content-type')?.includes('text/plain'), 'Metrics must be text/plain');
    assert.ok(metrics.text.includes('storevize_http_requests_total'), 'Missing Prometheus request counter');
    assert.ok(metrics.text.includes('storevize_http_request_duration_ms_bucket'), 'Missing latency histogram');
  });

  it('Authentication: rejects unauthenticated, tampered tokens, weak passwords, and revokes on logout', async () => {
    const unauth = await api('/auth/me');
    assert.equal(unauth.status, 401);

    const tampered = await api('/auth/me', {
      headers: { Authorization: 'Bearer eyJ1c2VySWQiOiJhZG1pbiJ9.forged_sig' },
    });
    assert.equal(tampered.status, 401);

    const weakPwd = await api('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Weak User',
        email: `weak_${Date.now()}@example.com`,
        password: 'onlyletters',
        businessName: 'Weak Biz',
      }),
    });
    assert.equal(weakPwd.status, 400);

    // Login -> Verify /me -> Logout -> Verify token is revoked (401)
    const session = await loginDemo('solstice');
    const meBefore = await api('/auth/me', { headers: { Authorization: `Bearer ${session.token}` } });
    assert.equal(meBefore.status, 200);

    const logoutRes = await api('/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.token}` },
    });
    assert.equal(logoutRes.status, 201);

    const meAfter = await api('/auth/me', { headers: { Authorization: `Bearer ${session.token}` } });
    assert.equal(meAfter.status, 401, 'Revoked token must be rejected after logout');
  });

  it('Strict multi-tenant isolation & RBAC across all protected store endpoints', async () => {
    const alder = await loginDemo('alder');
    const solstice = await loginDemo('solstice');
    const alderStoreId = alder.stores[0].id;
    const solsticeStoreId = solstice.stores[0].id;

    // Tenant B (solstice) trying to access Tenant A (alder) store resources must ALWAYS get 403
    const crossTenantChecks = [
      api(`/stores/${alderStoreId}/catalog/products`, { headers: { Authorization: `Bearer ${solstice.token}` } }),
      api(`/stores/${alderStoreId}/commerce/orders`, { headers: { Authorization: `Bearer ${solstice.token}` } }),
      api(`/stores/${alderStoreId}/operations/inventory`, { headers: { Authorization: `Bearer ${solstice.token}` } }),
      api(`/stores/${alderStoreId}/operations/customers`, { headers: { Authorization: `Bearer ${solstice.token}` } }),
      api(`/stores/${alderStoreId}/growth/analytics`, { headers: { Authorization: `Bearer ${solstice.token}` } }),
      api(`/stores/${alderStoreId}/growth/integrations`, { headers: { Authorization: `Bearer ${solstice.token}` } }),
      api(`/auth/stores/${alderStoreId}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${solstice.token}` },
        body: JSON.stringify({ name: 'Hijacked Store' }),
      }),
    ];

    const results = await Promise.all(crossTenantChecks);
    for (const r of results) {
      assert.equal(r.status, 403, `Expected 403 on cross-tenant access, got ${r.status}`);
    }

    // Tenant B (merchant role) must NOT access Platform Super-Admin console
    const platformDenied = await api('/platform/overview', {
      headers: { Authorization: `Bearer ${solstice.token}` },
    });
    assert.equal(platformDenied.status, 403);

    // Tenant A (super_admin) can access its own store and NOT Tenant B's store via merchant routes
    const reverseCross = await api(`/stores/${solsticeStoreId}/catalog/products`, {
      headers: { Authorization: `Bearer ${alder.token}` },
    });
    assert.equal(reverseCross.status, 403);
  });

  it('SSRF protection on webhooks, CSV formula neutralization, and secret redaction', async () => {
    const alder = await loginDemo('alder');
    const storeId = alder.stores[0].id;

    const ssrfLoopback = await api(`/stores/${storeId}/growth/webhooks`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${alder.token}` },
      body: JSON.stringify({ url: 'http://127.0.0.1:9000/internal', events: ['order.created'] }),
    });
    assert.equal(ssrfLoopback.status, 400, 'Loopback webhook URL must be blocked');

    const ssrfMetadata = await api(`/stores/${storeId}/growth/webhooks`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${alder.token}` },
      body: JSON.stringify({ url: 'http://169.254.169.254/latest/meta-data/', events: ['order.created'] }),
    });
    assert.equal(ssrfMetadata.status, 400, 'Cloud metadata IP webhook URL must be blocked');

    assert.equal(sanitizeCsvCell('=SUM(A1:A5)'), "'=SUM(A1:A5)");
    assert.equal(sanitizeCsvCell('+cmd|calc'), "'+cmd|calc");
    assert.equal(sanitizeCsvCell('Safe Product'), 'Safe Product');

    const redacted = redactSensitive({
      email: 'a@b.com',
      password: 'secret-value',
      apiKey: 'sk_live_123',
      nested: { saltKey: 'abc', token: 'Bearer xyz' },
    }) as Record<string, unknown>;
    assert.equal(redacted.password, '[REDACTED]');
    assert.equal(redacted.apiKey, '[REDACTED]');
    assert.equal((redacted.nested as Record<string, unknown>).saltKey, '[REDACTED]');
  });

  it('Payment security: blocks unsigned/forged verification, validates PhonePe/Paytm crypto, prevents replay', async () => {
    // 1. Cryptographic signature unit checks
    const payloadB64 = Buffer.from(JSON.stringify({ code: 'PAYMENT_SUCCESS', amount: 120000 })).toString('base64');
    const xVerify = generatePhonePeXVerify(payloadB64, '', 'unit-test-salt', '1');
    assert.equal(verifyPhonePeXVerify(payloadB64, xVerify, 'unit-test-salt', '1'), true);
    assert.equal(verifyPhonePeXVerify(payloadB64, `${xVerify.slice(0, -2)}99`, 'unit-test-salt', '1'), false);

    const paytmParams = { MID: 'TEST_MID', ORDER_ID: 'ORD_1001', TXN_AMOUNT: '499.00' };
    const checksum = generatePaytmChecksum(paytmParams, 'unit-paytm-secret');
    assert.equal(verifyPaytmChecksum(paytmParams, checksum, 'unit-paytm-secret'), true);
    assert.equal(verifyPaytmChecksum({ ...paytmParams, TXN_AMOUNT: '1.00' }, checksum, 'unit-paytm-secret'), false);

    // 2. Live API verification bypass & replay attack test
    const sf = await api('/storefront/alder-loom');
    assert.equal(sf.status, 200);
    const products = (sf.json as { products: { id: string; stock: number; type: string }[] }).products;
    const item = products.find((p) => p.type === 'physical' && p.stock > 2) ?? products[0];

    const checkout = await api('/storefront/alder-loom/checkout', {
      method: 'POST',
      body: JSON.stringify({
        items: [{ productId: item.id, quantity: 1 }],
        customerName: 'Security Auditor',
        customerEmail: 'audit-pay@example.com',
        shippingAddress: { line1: '42 Audit St', city: 'Bengaluru', region: 'KA', postalCode: '560001', country: 'IN' },
        paymentProvider: 'phonepe',
        currencyCode: 'INR',
      }),
    });
    assert.equal(checkout.status, 201);
    const orderId = (checkout.json as { order: { id: string } }).order.id;

    // Attack A: attempt verify WITHOUT verificationToken -> MUST BE REJECTED (400)
    const bypassNoToken = await api('/storefront/alder-loom/payments/verify', {
      method: 'POST',
      body: JSON.stringify({ orderId, transactionId: 'FAKE_TXN_001' }),
    });
    assert.equal(bypassNoToken.status, 400, 'Unsigned payment verification must be rejected');

    // Attack B: attempt verify WITH forged verificationToken -> MUST BE REJECTED (400)
    const bypassForged = await api('/storefront/alder-loom/payments/verify', {
      method: 'POST',
      body: JSON.stringify({ orderId, transactionId: 'FAKE_TXN_002', verificationToken: 'deadbeefdeadbeefdeadbeefdeadbeef' }),
    });
    assert.equal(bypassForged.status, 400, 'Forged payment verification token must be rejected');

    // Legitimate flow: initiate -> verify with server-issued token -> 201 Paid
    const init = await api('/storefront/alder-loom/payments/initiate', {
      method: 'POST',
      body: JSON.stringify({ orderId }),
    });
    assert.equal(init.status, 201);
    const session = (init.json as { session: { merchantTransactionId: string; verificationToken: string } }).session;

    const validVerify = await api('/storefront/alder-loom/payments/verify', {
      method: 'POST',
      body: JSON.stringify({
        orderId,
        transactionId: session.merchantTransactionId,
        verificationToken: session.verificationToken,
        upiId: 'auditor@ybl',
      }),
    });
    assert.equal(validVerify.status, 201);
    assert.equal((validVerify.json as { order: { paymentStatus: string } }).order.paymentStatus, 'paid');

    // Attack C: replay verify on already-paid order -> MUST BE REJECTED (409)
    const replay = await api('/storefront/alder-loom/payments/verify', {
      method: 'POST',
      body: JSON.stringify({
        orderId,
        transactionId: session.merchantTransactionId,
        verificationToken: session.verificationToken,
      }),
    });
    assert.equal(replay.status, 409, 'Replaying payment verification on an already-paid order must be rejected');
  });

  it('Concurrency & Idempotency: prevents overselling under 12 parallel checkouts and deduplicates Idempotency-Key', async () => {
    const alder = await loginDemo('alder');
    const storeId = alder.stores[0].id;
    const sku = `RACE-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    // Create a limited-stock product (stock = 3)
    const created = await api(`/stores/${storeId}/catalog/products`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${alder.token}` },
      body: JSON.stringify({
        title: 'Concurrency Test Limited Edition Mug',
        description: 'Limited stock item for race condition verification.',
        type: 'physical',
        status: 'active',
        sku,
        price: 25,
        stock: 3,
      }),
    });
    assert.equal(created.status, 201);
    const productId = (created.json as { product: { id: string } }).product.id;

    try {
      // 1. Test Idempotency-Key deduplication first (2 identical requests -> 1 stock deducted, same order ID)
      const idemKey = `idem_${crypto.randomUUID()}`;
      const payload = JSON.stringify({
        items: [{ productId, quantity: 1 }],
        customerName: 'Idempotent Buyer',
        customerEmail: 'idem@example.com',
        shippingAddress: { line1: '100 Safe Ave', city: 'Portland', region: 'OR', postalCode: '97205', country: 'US' },
        paymentProvider: 'cod',
      });
      const first = await api('/storefront/alder-loom/checkout', {
        method: 'POST',
        headers: { 'Idempotency-Key': idemKey },
        body: payload,
      });
      const second = await api('/storefront/alder-loom/checkout', {
        method: 'POST',
        headers: { 'Idempotency-Key': idemKey },
        body: payload,
      });
      assert.equal(first.status, 201);
      assert.equal(second.status, 201);
      assert.equal(
        (first.json as { order: { id: string } }).order.id,
        (second.json as { order: { id: string } }).order.id,
        'Duplicate Idempotency-Key must return the exact same order',
      );
      assert.equal(second.headers.get('x-idempotent-replay'), 'true');

      // Now 2 units remain. Fire 12 concurrent checkouts requesting 1 unit each!
      const raceCalls = Array.from({ length: 12 }, (_, idx) =>
        api('/storefront/alder-loom/checkout', {
          method: 'POST',
          body: JSON.stringify({
            items: [{ productId, quantity: 1 }],
            customerName: `Racer ${idx}`,
            customerEmail: `racer${idx}@example.com`,
            shippingAddress: { line1: '500 Race Rd', city: 'Austin', region: 'TX', postalCode: '78701', country: 'US' },
            paymentProvider: 'cod',
          }),
        }),
      );
      const raceResults = await Promise.all(raceCalls);
      const succeeded = raceResults.filter((r) => r.status === 201).length;
      const rejected = raceResults.filter((r) => r.status === 409).length;

      assert.equal(succeeded, 2, `Expected exactly 2 concurrent checkouts to succeed for remaining stock=2, got ${succeeded}`);
      assert.equal(rejected, 10, `Expected 10 concurrent checkouts to fail with 409 Conflict, got ${rejected}`);

      // Verify stock is strictly 0 (never negative)
      const list = await api(`/stores/${storeId}/catalog/products?search=${sku}`, {
        headers: { Authorization: `Bearer ${alder.token}` },
      });
      const prod = (list.json as { products: { id: string; stock: number }[] }).products.find((p) => p.id === productId);
      assert.equal(prod?.stock, 0, 'Final stock must be strictly 0 with zero overselling');
    } finally {
      // Clean up temporary test product
      await api(`/stores/${storeId}/catalog/products/${productId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${alder.token}` },
      });
    }
  });

  it('GDPR Customer Export & Right-to-Erasure workflow', async () => {
    const alder = await loginDemo('alder');
    const storeId = alder.stores[0].id;
    const uniqueEmail = `gdpr_${Date.now()}@example.com`;

    const created = await api(`/stores/${storeId}/operations/customers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${alder.token}` },
      body: JSON.stringify({ name: 'Privacy Subject', email: uniqueEmail, phone: '+91-9876543210' }),
    });
    assert.equal(created.status, 201);
    const customerId = (created.json as { customer: { id: string } }).customer.id;

    const exported = await api(`/stores/${storeId}/operations/customers/${customerId}/export`, {
      headers: { Authorization: `Bearer ${alder.token}` },
    });
    assert.equal(exported.status, 200);
    assert.equal((exported.json as { dataSubject: { email: string } }).dataSubject.email, uniqueEmail);

    const erased = await api(`/stores/${storeId}/operations/customers/${customerId}/erase`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${alder.token}` },
    });
    assert.equal(erased.status, 200);

    const afterErase = await api(`/stores/${storeId}/operations/customers/${customerId}/export`, {
      headers: { Authorization: `Bearer ${alder.token}` },
    });
    assert.equal((afterErase.json as { dataSubject: { name: string } }).dataSubject.name, 'Erased Customer');
    assert.ok(
      (afterErase.json as { dataSubject: { email: string } }).dataSubject.email.endsWith('@anonymized.invalid'),
      'Email must be anonymized after erasure',
    );
  });

  it('Storefront cache (X-Cache HIT, ETag 304) and Rate Limiting (429 + Retry-After)', async () => {
    const first = await api('/storefront/alder-loom');
    assert.equal(first.status, 200);
    const etag = first.headers.get('etag');
    assert.ok(etag, 'Storefront must return ETag header');

    const second = await api('/storefront/alder-loom');
    assert.equal(second.status, 200);
    assert.equal(second.headers.get('x-cache'), 'HIT', 'Second storefront request should be served from cache');

    const notModified = await api('/storefront/alder-loom', {
      headers: { 'If-None-Match': etag! },
    });
    assert.equal(notModified.status, 304, 'Matching If-None-Match must return 304 Not Modified');

    // Rate limiting verification using isolated test bucket key (never interferes with other requests)
    const testKey = `rl_${crypto.randomBytes(4).toString('hex')}`;
    let got429 = false;
    let retryAfter: string | null = null;
    for (let i = 0; i < 35; i++) {
      const r = await api('/auth/login', {
        method: 'POST',
        headers: { 'X-RateLimit-Test-Key': testKey },
        body: JSON.stringify({ email: 'nobody@example.com', password: 'wrong' }),
      });
      if (r.status === 429) {
        got429 = true;
        retryAfter = r.headers.get('retry-after');
        break;
      }
    }
    assert.equal(got429, true, 'Auth endpoint must return 429 Too Many Requests when rate limit is exceeded');
    assert.ok(retryAfter, '429 response must include Retry-After header');
  });

  it('Performance & Load Benchmark: 100 concurrent cached storefront requests stay well under 200ms p95', async () => {
    // Prime cache
    await api('/storefront/alder-loom');

    const latencies: number[] = [];
    const batch = Array.from({ length: 100 }, async () => {
      const t0 = performance.now();
      const res = await api('/storefront/alder-loom');
      latencies.push(performance.now() - t0);
      assert.equal(res.status, 200);
    });
    await Promise.all(batch);
    latencies.sort((a, b) => a - b);
    const p50 = latencies[Math.floor(latencies.length * 0.5)];
    const p95 = latencies[Math.floor(latencies.length * 0.95)];
    const p99 = latencies[Math.floor(latencies.length * 0.99)];

    console.log(
      `[NFR BENCHMARK] 100 concurrent GET /storefront/alder-loom -> p50=${p50.toFixed(2)}ms p95=${p95.toFixed(2)}ms p99=${p99.toFixed(2)}ms`,
    );
    assert.ok(p95 < 200, `Expected cached storefront p95 < 200ms, measured ${p95.toFixed(2)}ms`);
  });
});

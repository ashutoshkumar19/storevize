import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ALL_THEMES, THEME_DEFINITIONS, VALID_THEME_IDS } from '../../../shared/theme-catalog';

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
  return res.json as { token: string; user: { id: string; tenantId: string }; stores: { id: string; slug: string }[] };
}

describe('StoreVize 100-Theme End-to-End Accuracy & NFR Verification Suite', () => {
  it('Enforces tenant isolation (403) and input validation (400) on theme switch endpoints', async () => {
    const alder = await loginDemo('alder');
    const solstice = await loginDemo('solstice');
    const alderStoreId = alder.stores[0].id;

    // Cross-tenant theme switch attempt must return 403 Forbidden
    const crossSwitch = await api(`/stores/${alderStoreId}/growth/theme/switch`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${solstice.token}` },
      body: JSON.stringify({ themeId: 'supercar-carbon' }),
    });
    assert.equal(crossSwitch.status, 403, 'Cross-tenant theme switch must be blocked with 403');

    // Invalid / malicious theme IDs must return 400 Bad Request
    for (const badId of ['nonexistent-theme', '<script>alert(1)</script>', "'; DROP TABLE stores;--", '']) {
      const badRes = await api(`/stores/${alderStoreId}/growth/theme/switch`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${alder.token}` },
        body: JSON.stringify({ themeId: badId }),
      });
      assert.equal(badRes.status, 400, `Invalid themeId "${badId}" must be rejected with 400`);
    }
  });

  it('Switches through ALL 100+ themes end-to-end, verifying payload accuracy, cache invalidation, ETag 304, latency, and commerce data preservation', async () => {
    assert.equal(ALL_THEMES.length, 100, 'Expected 100+ themes in catalog');
    const alder = await loginDemo('alder');
    const store = alder.stores[0];
    const authHeader = { Authorization: `Bearer ${alder.token}` };

    // Capture baseline store state before switching all 91 themes
    const beforeSf = await api(`/storefront/${store.slug}`);
    assert.equal(beforeSf.status, 200);
    const baseline = beforeSf.json as {
      store: { activeThemeId: string };
      products: unknown[];
      categories: unknown[];
      themeConfig: { themeId: string };
    };
    const originalThemeId = baseline.themeConfig.themeId;
    const baselineProductCount = baseline.products.length;
    const baselineCategoryCount = baseline.categories.length;

    const beforeOrdersRes = await api(`/stores/${store.id}/commerce/orders`, { headers: authHeader });
    assert.equal(beforeOrdersRes.status, 200);
    const baselineOrderCount = (beforeOrdersRes.json as { orders: unknown[] }).orders.length;

    const switchLatencies: number[] = [];
    const cachedReadLatencies: number[] = [];

    try {
      for (const themeId of VALID_THEME_IDS) {
        const expected = THEME_DEFINITIONS[themeId];

        // 1. Switch theme
        const tSwitch = performance.now();
        const sw = await api(`/stores/${store.id}/growth/theme/switch`, {
          method: 'POST',
          headers: authHeader,
          body: JSON.stringify({ themeId }),
        });
        switchLatencies.push(performance.now() - tSwitch);
        assert.equal(sw.status, 201, `Switch to theme "${themeId}" failed with HTTP ${sw.status}`);
        const swCfg = (sw.json as { themeConfig: { themeId: string; primaryColor: string; accentColor: string } }).themeConfig;
        assert.equal(swCfg.themeId, themeId);
        assert.equal(swCfg.primaryColor, expected.primaryHex);
        assert.equal(swCfg.accentColor, expected.accentHex);

        // 2. Public storefront reflects new theme immediately (cache invalidated) with security headers & ETag
        const sfMiss = await api(`/storefront/${store.slug}`);
        assert.equal(sfMiss.status, 200, `Storefront load failed for theme "${themeId}"`);
        assert.equal(sfMiss.headers.get('x-content-type-options'), 'nosniff');
        assert.ok(sfMiss.headers.get('x-request-id'), `Missing X-Request-Id for theme "${themeId}"`);
        const etag = sfMiss.headers.get('etag');
        assert.ok(etag, `Missing ETag for theme "${themeId}"`);

        const sfData = sfMiss.json as {
          store: { activeThemeId: string };
          themeConfig: { themeId: string; primaryColor: string; accentColor: string; backgroundColor: string; sections: unknown[] };
          products: unknown[];
          categories: unknown[];
        };
        assert.equal(sfData.store.activeThemeId, themeId, `store.activeThemeId mismatch for "${themeId}"`);
        assert.equal(sfData.themeConfig.themeId, themeId, `themeConfig.themeId mismatch for "${themeId}"`);
        assert.equal(sfData.themeConfig.primaryColor, expected.primaryHex);
        assert.equal(sfData.themeConfig.accentColor, expected.accentHex);
        assert.equal(sfData.themeConfig.backgroundColor, expected.bgHex);
        assert.ok(sfData.themeConfig.sections.length >= 5, `Theme "${themeId}" missing default sections`);
        assert.equal(sfData.products.length, baselineProductCount, `Product count drifted on theme "${themeId}"`);
        assert.equal(sfData.categories.length, baselineCategoryCount, `Category count drifted on theme "${themeId}"`);

        // 3. Second GET is served from StorefrontCache (X-Cache: HIT)
        const tRead = performance.now();
        const sfHit = await api(`/storefront/${store.slug}`);
        cachedReadLatencies.push(performance.now() - tRead);
        assert.equal(sfHit.status, 200);
        assert.equal(sfHit.headers.get('x-cache'), 'HIT', `Expected X-Cache HIT for theme "${themeId}"`);

        // 4. Conditional GET with matching ETag returns 304 Not Modified
        const sf304 = await api(`/storefront/${store.slug}`, {
          headers: { 'If-None-Match': etag! },
        });
        assert.equal(sf304.status, 304, `Expected 304 Not Modified for theme "${themeId}"`);
      }

      // 5. Verify snapshot rollback works after switching
      const restoreRes = await api(`/stores/${store.id}/growth/theme/restore`, {
        method: 'POST',
        headers: authHeader,
        body: JSON.stringify({ index: 0 }),
      });
      assert.equal(restoreRes.status, 201, 'Snapshot restore should return 201');
      assert.equal(
        (restoreRes.json as { themeConfig: { themeId: string } }).themeConfig.themeId,
        VALID_THEME_IDS[VALID_THEME_IDS.length - 2],
        'Snapshot restore should revert to the immediately preceding theme',
      );

      // 6. Verify orders & commerce data remained 100% intact across all 91 switches
      const afterOrdersRes = await api(`/stores/${store.id}/commerce/orders`, { headers: authHeader });
      assert.equal(afterOrdersRes.status, 200);
      assert.equal(
        (afterOrdersRes.json as { orders: unknown[] }).orders.length,
        baselineOrderCount,
        'Order records must be preserved untouched across all 91 theme switches',
      );

      // 7. Report and assert NFR latency budgets across all 91 themes
      switchLatencies.sort((a, b) => a - b);
      cachedReadLatencies.sort((a, b) => a - b);
      const swP50 = switchLatencies[Math.floor(switchLatencies.length * 0.5)];
      const swP95 = switchLatencies[Math.floor(switchLatencies.length * 0.95)];
      const rdP50 = cachedReadLatencies[Math.floor(cachedReadLatencies.length * 0.5)];
      const rdP95 = cachedReadLatencies[Math.floor(cachedReadLatencies.length * 0.95)];
      console.log(
        `[100-THEME E2E NFR] Switch (100x): p50=${swP50.toFixed(2)}ms p95=${swP95.toFixed(2)}ms | Cached Read (100x): p50=${rdP50.toFixed(2)}ms p95=${rdP95.toFixed(2)}ms`,
      );
      assert.ok(swP95 < 250, `Expected theme switch p95 < 250ms, measured ${swP95.toFixed(2)}ms`);
      assert.ok(rdP95 < 100, `Expected cached storefront read p95 < 100ms, measured ${rdP95.toFixed(2)}ms`);
    } finally {
      // Always restore original store theme
      await api(`/stores/${store.id}/growth/theme/switch`, {
        method: 'POST',
        headers: authHeader,
        body: JSON.stringify({ themeId: originalThemeId }),
      });
    }
  });
});

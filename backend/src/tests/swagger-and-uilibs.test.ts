import assert from 'node:assert/strict';
import test from 'node:test';
import { ALL_THEMES, ALL_THEMES_ALPHABETICAL } from '../../../shared/theme-catalog';
import { isValidUiLibraryId, UI_LIBRARIES, VALID_UI_LIBRARY_IDS } from '../../../shared/ui-libraries';
import { buildOpenApiSpec } from '../modules/platform/openapi.spec';

test('OpenAPI 3.1 spec documents all platform, merchant, connector, and storefront endpoints with schemas & examples', () => {
  const spec = buildOpenApiSpec();
  assert.equal(spec.openapi, '3.1.0');
  assert.ok(Array.isArray(spec.tags) && spec.tags.length === 9, `Expected 9 OpenAPI tags, got ${spec.tags?.length}`);

  const paths = Object.keys(spec.paths || {});
  assert.ok(paths.length >= 60, `Expected at least 60 documented API paths, got ${paths.length}`);

  // Verify critical endpoints exist across all modules
  const requiredPaths = [
    '/platform/health',
    '/platform/openapi',
    '/auth/register',
    '/auth/login',
    '/stores/{storeId}/catalog/products',
    '/stores/{storeId}/commerce/orders',
    '/stores/{storeId}/commerce/pos/checkout',
    '/stores/{storeId}/operations/inventory',
    '/stores/{storeId}/growth/theme',
    '/stores/{storeId}/growth/theme/switch',
    '/stores/{storeId}/connectors',
    '/stores/{storeId}/connectors/logistics/rates',
    '/stores/{storeId}/domains',
    '/storefront/resolve-host',
    '/storefront/{slug}',
    '/storefront/{slug}/checkout',
    '/storefront/{slug}/payments/initiate',
    '/storefront/{slug}/payments/verify',
  ];
  const specPaths = spec.paths as Record<string, Record<string, Record<string, unknown>>>;
  for (const p of requiredPaths) {
    assert.ok(specPaths[p], `Missing required OpenAPI path: ${p}`);
  }

  // Verify every operation has a summary, tags, and at least one response
  let operationCount = 0;
  for (const [pathKey, methods] of Object.entries(specPaths)) {
    for (const [method, op] of Object.entries(methods)) {
      operationCount++;
      assert.ok(typeof op.summary === 'string' && op.summary.length > 5, `${method.toUpperCase()} ${pathKey} missing summary`);
      assert.ok(Array.isArray(op.tags) && op.tags.length > 0, `${method.toUpperCase()} ${pathKey} missing tags`);
      assert.ok(op.responses && Object.keys(op.responses as object).length > 0, `${method.toUpperCase()} ${pathKey} missing responses`);
    }
  }
  assert.ok(operationCount >= 70, `Expected at least 70 documented operations, got ${operationCount}`);

  // Verify ThemeConfig schema documents uiLibrary enum
  const themeConfigSchema = spec.components.schemas.ThemeConfig as {
    properties: { uiLibrary: { enum: string[] } };
  };
  assert.deepEqual(
    [...themeConfigSchema.properties.uiLibrary.enum].sort(),
    [...VALID_UI_LIBRARY_IDS].sort(),
  );
});

test('ALL_THEMES_ALPHABETICAL contains all 100+ themes strictly sorted A–Z by display name', () => {
  assert.equal(ALL_THEMES_ALPHABETICAL.length, 100);
  assert.equal(ALL_THEMES_ALPHABETICAL.length, ALL_THEMES.length);
  for (let i = 1; i < ALL_THEMES_ALPHABETICAL.length; i++) {
    const prev = ALL_THEMES_ALPHABETICAL[i - 1].name;
    const curr = ALL_THEMES_ALPHABETICAL[i].name;
    assert.ok(
      prev.localeCompare(curr) <= 0,
      `Themes not sorted alphabetically at index ${i}: "${prev}" came before "${curr}"`,
    );
  }
});

test('UI_LIBRARIES exposes all 9 storefront component libraries sorted alphabetically with validation', () => {
  assert.equal(UI_LIBRARIES.length, 9);
  const expectedIds = ['antd', 'bootstrap', 'chakra', 'daisyui', 'heroui', 'mantine', 'mui', 'native', 'shadcn'];
  assert.deepEqual([...VALID_UI_LIBRARY_IDS].sort(), expectedIds);

  for (let i = 1; i < UI_LIBRARIES.length; i++) {
    const prev = UI_LIBRARIES[i - 1].name;
    const curr = UI_LIBRARIES[i].name;
    assert.ok(prev.localeCompare(curr) <= 0, `UI libraries not sorted A–Z: "${prev}" before "${curr}"`);
  }

  for (const id of expectedIds) {
    assert.equal(isValidUiLibraryId(id), true);
  }
  assert.equal(isValidUiLibraryId('unknown-lib'), false);
  assert.equal(isValidUiLibraryId(123), false);
});

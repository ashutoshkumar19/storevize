import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SYSTEM_INDUSTRY_BLUEPRINTS,
  buildStoreIndustryConfigFromBlueprint,
  createCustomIndustryBlueprint,
  generateVariantCombinations,
  getIndustryBlueprint,
  mergeBlueprintUpdateNonDestructively,
  validateProductAttributesAgainstConfig,
} from './industry-blueprints';

test('system blueprints cover core industries and resolve defaults cleanly', () => {
  assert.ok(SYSTEM_INDUSTRY_BLUEPRINTS.length >= 12);
  const auto = getIndustryBlueprint('automotive');
  assert.equal(auto.id, 'automotive');
  assert.ok(auto.attributeDefinitions.some((a) => a.key === 'oem_part_number'));
  assert.ok(auto.posProfile.enabledModules.includes('vehicle_fitment'));

  const books = getIndustryBlueprint('books');
  assert.ok(books.attributeDefinitions.some((a) => a.key === 'isbn'));
  assert.ok(books.posProfile.enabledModules.includes('isbn_lookup'));
});

test('custom blueprint creation clones starting blueprint and remains editable', () => {
  const custom = createCustomIndustryBlueprint({
    name: 'Vintage Vinyl & Turntables',
    baseBlueprintId: 'electronics',
    tenantId: 'tenant_1',
  });
  assert.equal(custom.isSystem, false);
  assert.equal(custom.tenantId, 'tenant_1');
  assert.ok(custom.slug.includes('vintage-vinyl'));
  assert.ok(custom.attributeDefinitions.some((a) => a.key === 'brand'));
});

test('attribute validation checks required, numeric ranges, and regex patterns', () => {
  const booksCfg = buildStoreIndustryConfigFromBlueprint('scfg_1', 'store_1', 'tenant_1', getIndustryBlueprint('books'));
  const badIsbn = validateProductAttributesAgainstConfig({ author: 'J. Doe', isbn: 'BAD' }, booksCfg, { strictRequired: true });
  assert.equal(badIsbn.valid, false);
  assert.ok(badIsbn.errors.some((e) => e.includes('ISBN')));

  const goodIsbn = validateProductAttributesAgainstConfig(
    { author: '  Jane Austen  ', isbn: '978-0141439518' },
    booksCfg,
    { strictRequired: true },
  );
  assert.equal(goodIsbn.valid, true);
  assert.equal(goodIsbn.normalized.author, 'Jane Austen');

  const autoCfg = buildStoreIndustryConfigFromBlueprint('scfg_2', 'store_2', 'tenant_1', getIndustryBlueprint('automotive'));
  const badYear = validateProductAttributesAgainstConfig(
    { brand: 'Bosch', manufacturing_year: '1800' },
    autoCfg,
    { strictRequired: true },
  );
  assert.equal(badYear.valid, false);
});

test('non-destructive blueprint merge preserves admin customizedKeys', () => {
  const bp = getIndustryBlueprint('clothing');
  const cfg = buildStoreIndustryConfigFromBlueprint('scfg_c', 'store_c', 't1', bp);
  cfg.customizedKeys = ['attributeDefinitions'];
  cfg.attributeDefinitions = cfg.attributeDefinitions.filter((a) => a.key !== 'pattern');

  const updatedBp = { ...bp, version: 2 };
  const merged = mergeBlueprintUpdateNonDestructively(cfg, updatedBp);
  assert.equal(merged.blueprintVersion, 2);
  assert.equal(merged.attributeDefinitions.some((a) => a.key === 'pattern'), false);
  assert.ok(merged.attributeGroups.length > 0);
});

test('variant combination generator builds SKU matrix across axes', () => {
  const combos = generateVariantCombinations('TEE', 35, 12, [
    { name: 'Size', values: ['S', 'M'] },
    { name: 'Color', values: ['Black', 'White'] },
  ]);
  assert.equal(combos.length, 4);
  assert.equal(combos[0].title, 'S / Black');
  assert.equal(combos[0].sku, 'TEE-S-BLAC');
});

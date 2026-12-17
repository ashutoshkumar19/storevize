import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLinkDestinations,
  resolveStorefrontLink,
  sanitizeExternalHref,
  sanitizeRichHtml,
} from './link-resolver';
import type { CmsPage } from './types';

const samplePages: CmsPage[] = [
  {
    id: 'cms_ret',
    storeId: 'store_1',
    tenantId: 't1',
    slug: 'returns-and-refunds',
    title: 'Return Policy',
    kind: 'policy',
    status: 'published',
    content: '30-day returns.',
    seoTitle: 'Return Policy',
    seoDescription: '',
    updatedAt: '2026-12-01T00:00:00Z',
  },
];

test('buildLinkDestinations filters by @query across system, custom pages, categories & products', () => {
  const all = buildLinkDestinations({
    cmsPages: samplePages,
    categories: [{ id: 'cat_1', storeId: 'store_1', tenantId: 't1', name: 'Brakes', slug: 'brakes', parentId: null, description: '', sortOrder: 1 }],
    query: '@return',
  });
  assert.equal(all.length, 1);
  assert.equal(all[0].group, 'Custom Pages');
  assert.equal(all[0].linkRef.refId, 'cms_ret');
});

test('resolveStorefrontLink tracks custom page by refId even after slug rename', () => {
  const route = resolveStorefrontLink(
    'cms:old-return-slug',
    { type: 'cms_page', refId: 'cms_ret', slug: 'old-return-slug', label: 'Return Policy' },
    { cmsPages: samplePages },
  );
  assert.deepEqual(route, { kind: 'cms', slug: 'returns-and-refunds' });
});

test('sanitizers block javascript: URIs and dangerous HTML tags', () => {
  assert.equal(sanitizeExternalHref('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalHref('https://example.com/guide'), 'https://example.com/guide');
  const cleaned = sanitizeRichHtml('<p onclick="alert(1)">Hello</p><script>evil()</script>');
  assert.ok(!cleaned.includes('<script>'));
  assert.ok(!cleaned.includes('onclick'));
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DOC_CATEGORIES,
  DOC_CHAPTERS,
  getAdjacentChapters,
  getChapterById,
  searchDocs,
} from './index';

test('documentation catalog has 14 unique chapters covering all categories and subsections', () => {
  assert.equal(DOC_CHAPTERS.length, 14);
  const categoryIds = new Set(DOC_CATEGORIES.map((c) => c.id));
  const chapterIds = new Set<string>();

  for (const ch of DOC_CHAPTERS) {
    assert.ok(!chapterIds.has(ch.id), `Duplicate chapter id: ${ch.id}`);
    chapterIds.add(ch.id);
    assert.ok(categoryIds.has(ch.categoryId), `Unknown categoryId: ${ch.categoryId}`);
    assert.ok(ch.subsections.length >= 2, `Chapter ${ch.id} should have at least 2 subsections`);
  }
});

test('documentation search locates local setup, AWS, GCP/GCS, Azure, PhonePe, Paytm, themes, and connectors', () => {
  const queries: [string, string][] = [
    ['aws rds', 'cloud-aws'],
    ['google cloud gcs', 'cloud-gcp'],
    ['azure container apps', 'cloud-azure'],
    ['phonepe x-verify', 'payments-gateways'],
    ['paytm checksum', 'payments-gateways'],
    ['shiprocket delhivery', 'connectors-hub'],
    ['100+ themes automobile', 'themes-instant-site'],
    ['base repository', 'getting-started'],
  ];

  for (const [query, expectedChapterId] of queries) {
    const hits = searchDocs(query);
    assert.ok(hits.length > 0, `Expected search hits for "${query}"`);
    assert.ok(
      hits.some((h) => h.chapter.id === expectedChapterId),
      `Expected "${expectedChapterId}" in search results for "${query}"`,
    );
  }
});

test('chapter lookup and adjacent pagination work cleanly at boundaries', () => {
  assert.equal(getChapterById('unknown-id').id, DOC_CHAPTERS[0].id);
  const firstAdj = getAdjacentChapters(DOC_CHAPTERS[0].id);
  assert.equal(firstAdj.prev, null);
  assert.equal(firstAdj.next?.id, DOC_CHAPTERS[1].id);

  const last = DOC_CHAPTERS[DOC_CHAPTERS.length - 1];
  const lastAdj = getAdjacentChapters(last.id);
  assert.equal(lastAdj.next, null);
  assert.ok(lastAdj.prev !== null);
});

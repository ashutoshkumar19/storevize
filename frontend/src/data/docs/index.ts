import { FEATURE_GUIDE_CHAPTERS } from './featureGuidesDocs';
import { SETUP_AND_CLOUD_CHAPTERS } from './setupAndCloudDocs';
import type { DocCategory, DocChapter } from './types';

export * from './types';

export const DOC_CATEGORIES: DocCategory[] = [
  { id: 'getting-started', label: 'Getting Started & Local Setup', order: 1 },
  { id: 'deployment', label: 'Cloud Deployment (AWS, GCP, Azure)', order: 2 },
  { id: 'storefront-catalog', label: 'Stores, Catalog & 100 Themes', order: 3 },
  { id: 'payments-orders', label: 'Checkout, Payments, Orders & POS', order: 4 },
  { id: 'omnichannel-growth', label: '22 Connectors, B2B & Growth', order: 5 },
  { id: 'developers-ops', label: 'API, Security & Operations', order: 6 },
];

export const DOC_CHAPTERS: DocChapter[] = [...SETUP_AND_CLOUD_CHAPTERS, ...FEATURE_GUIDE_CHAPTERS];

export function getChapterById(id?: string): DocChapter {
  if (!id) return DOC_CHAPTERS[0];
  return DOC_CHAPTERS.find((c) => c.id === id) ?? DOC_CHAPTERS[0];
}

export function getAdjacentChapters(currentId: string): { prev: DocChapter | null; next: DocChapter | null } {
  const index = DOC_CHAPTERS.findIndex((c) => c.id === currentId);
  if (index < 0) return { prev: null, next: DOC_CHAPTERS[1] ?? null };
  return {
    prev: index > 0 ? DOC_CHAPTERS[index - 1] : null,
    next: index < DOC_CHAPTERS.length - 1 ? DOC_CHAPTERS[index + 1] : null,
  };
}

export interface DocSearchHit {
  chapter: DocChapter;
  matchedSubsections: { id: string; title: string }[];
  score: number;
}

export function searchDocs(rawQuery: string): DocSearchHit[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];
  const terms = query.split(/\s+/).filter(Boolean);

  const hits: DocSearchHit[] = [];
  for (const chapter of DOC_CHAPTERS) {
    let score = 0;
    const titleLower = chapter.title.toLowerCase();
    const summaryLower = chapter.summary.toLowerCase();
    const keywordBag = chapter.keywords.join(' ').toLowerCase();

    for (const term of terms) {
      if (titleLower.includes(term)) score += 10;
      if (keywordBag.includes(term)) score += 6;
      if (summaryLower.includes(term)) score += 4;
    }

    const matchedSubsections: { id: string; title: string }[] = [];
    for (const sub of chapter.subsections) {
      const subText = [
        sub.title,
        ...sub.paragraphs,
        ...(sub.bullets ?? []),
        ...(sub.steps?.map((s) => `${s.title} ${s.detail} ${s.code?.code ?? ''}`) ?? []),
        ...(sub.codeBlocks?.map((c) => `${c.title} ${c.code}`) ?? []),
        ...(sub.table ? [sub.table.caption ?? '', ...sub.table.headers, ...sub.table.rows.flat()] : []),
        ...(sub.example
          ? [sub.example.title, sub.example.scenario, ...sub.example.walkthrough, sub.example.outcome]
          : []),
        ...(sub.callout ? [sub.callout.title, sub.callout.body] : []),
      ]
        .join(' ')
        .toLowerCase();

      if (terms.every((t) => subText.includes(t)) || (terms.length > 1 && terms.some((t) => sub.title.toLowerCase().includes(t)))) {
        matchedSubsections.push({ id: sub.id, title: sub.title });
        score += 5;
      } else {
        for (const term of terms) {
          if (subText.includes(term)) score += 1;
        }
      }
    }

    if (score > 0) {
      hits.push({ chapter, matchedSubsections, score });
    }
  }

  return hits.sort((a, b) => b.score - a.score);
}

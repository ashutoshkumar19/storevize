import type { AdminSection } from '../../store/useAppStore';

export type DocCategoryId =
  | 'getting-started'
  | 'deployment'
  | 'storefront-catalog'
  | 'payments-orders'
  | 'omnichannel-growth'
  | 'developers-ops';

export interface DocCategory {
  id: DocCategoryId;
  label: string;
  order: number;
}

export interface DocCodeBlock {
  title: string;
  language: 'bash' | 'env' | 'json' | 'yaml' | 'typescript' | 'sql' | 'text';
  code: string;
}

export interface DocTable {
  caption?: string;
  headers: string[];
  rows: string[][];
}

export interface DocStep {
  title: string;
  detail: string;
  code?: DocCodeBlock;
}

export interface DocExample {
  title: string;
  scenario: string;
  walkthrough: string[];
  outcome: string;
  payload?: DocCodeBlock;
}

export interface DocCallout {
  tone: 'info' | 'warning' | 'security';
  title: string;
  body: string;
}

export interface DocSubsection {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
  steps?: DocStep[];
  codeBlocks?: DocCodeBlock[];
  table?: DocTable;
  example?: DocExample;
  callout?: DocCallout;
}

export interface DocQuickAction {
  label: string;
  target:
    | { type: 'admin'; section: AdminSection }
    | { type: 'storefront'; slug: string }
    | { type: 'platform' }
    | { type: 'openapi' };
}

export interface DocChapter {
  id: string;
  categoryId: DocCategoryId;
  chapterNumber: string;
  title: string;
  summary: string;
  readMinutes: number;
  audience: string;
  keywords: string[];
  quickAction?: DocQuickAction;
  subsections: DocSubsection[];
}

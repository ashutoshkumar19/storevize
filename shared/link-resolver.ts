import type { Category, CmsPage, LinkTargetRef, PageSection, Product } from './types';

export interface LinkDestinationOption {
  id: string;
  group: 'System Pages' | 'Custom Pages' | 'Categories' | 'Products' | 'Page Sections' | 'External';
  label: string;
  subtitle: string;
  target: string;
  linkRef: LinkTargetRef;
}

export const SYSTEM_LINK_DESTINATIONS: LinkDestinationOption[] = [
  {
    id: 'sys_home',
    group: 'System Pages',
    label: 'Home',
    subtitle: '/',
    target: 'home',
    linkRef: { type: 'system', refId: 'home', slug: 'home', label: 'Home' },
  },
  {
    id: 'sys_catalog',
    group: 'System Pages',
    label: 'All Products / Catalog',
    subtitle: '/catalog',
    target: 'catalog',
    linkRef: { type: 'system', refId: 'catalog', slug: 'catalog', label: 'Catalog' },
  },
  {
    id: 'sys_account',
    group: 'System Pages',
    label: 'Customer Account & Orders',
    subtitle: '/account',
    target: 'account',
    linkRef: { type: 'system', refId: 'account', slug: 'account', label: 'Account' },
  },
  {
    id: 'sys_checkout',
    group: 'System Pages',
    label: 'Checkout',
    subtitle: '/checkout',
    target: 'checkout',
    linkRef: { type: 'system', refId: 'checkout', slug: 'checkout', label: 'Checkout' },
  },
];

/**
 * Builds the unified autocomplete list of linkable destinations for the `@` picker.
 */
export function buildLinkDestinations(params: {
  cmsPages?: CmsPage[];
  categories?: Category[];
  products?: Product[];
  sections?: PageSection[];
  query?: string;
}): LinkDestinationOption[] {
  const options: LinkDestinationOption[] = [...SYSTEM_LINK_DESTINATIONS];

  for (const pg of params.cmsPages ?? []) {
    options.push({
      id: `cms_${pg.id}`,
      group: 'Custom Pages',
      label: pg.title,
      subtitle: `/pages/${pg.slug}${pg.status === 'draft' ? ' (draft)' : ''}`,
      target: `cms:${pg.slug}`,
      linkRef: { type: 'cms_page', refId: pg.id, slug: pg.slug, label: pg.title },
    });
  }

  for (const cat of params.categories ?? []) {
    options.push({
      id: `cat_${cat.id}`,
      group: 'Categories',
      label: cat.name,
      subtitle: `/catalog?category=${cat.slug || cat.id}`,
      target: `category:${cat.id}`,
      linkRef: { type: 'category', refId: cat.id, slug: cat.slug, label: cat.name },
    });
  }

  for (const prod of params.products ?? []) {
    options.push({
      id: `prod_${prod.id}`,
      group: 'Products',
      label: prod.title,
      subtitle: `SKU ${prod.sku}`,
      target: `product:${prod.id}`,
      linkRef: { type: 'product', refId: prod.id, slug: prod.slug, label: prod.title },
    });
  }

  for (const sec of params.sections ?? []) {
    if (!sec.title) continue;
    options.push({
      id: `sec_${sec.id}`,
      group: 'Page Sections',
      label: sec.title,
      subtitle: `#${sec.id}`,
      target: `#${sec.id}`,
      linkRef: { type: 'anchor', refId: sec.id, label: sec.title },
    });
  }

  const rawQ = (params.query ?? '').trim();
  const cleanQ = rawQ.startsWith('@') ? rawQ.slice(1).trim().toLowerCase() : rawQ.toLowerCase();

  let filtered = options;
  if (cleanQ) {
    filtered = options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(cleanQ) ||
        opt.subtitle.toLowerCase().includes(cleanQ) ||
        opt.group.toLowerCase().includes(cleanQ),
    );
  }

  if (rawQ && /^https?:\/\//i.test(rawQ.replace(/^@/, ''))) {
    const extUrl = rawQ.replace(/^@/, '').trim();
    filtered.unshift({
      id: `ext_${extUrl}`,
      group: 'External',
      label: `External URL: ${extUrl}`,
      subtitle: extUrl,
      target: extUrl,
      linkRef: { type: 'external', url: extUrl, label: extUrl },
    });
  }

  return filtered;
}

export type ResolvedStorefrontRoute =
  | { kind: 'home' }
  | { kind: 'catalog'; categoryId?: string }
  | { kind: 'product'; productId: string }
  | { kind: 'checkout' }
  | { kind: 'account' }
  | { kind: 'cms'; slug: string }
  | { kind: 'anchor'; sectionId: string }
  | { kind: 'external'; url: string };

/**
 * Resolves either a structured LinkTargetRef (preferred, survives slug renames) or legacy string target.
 */
export function resolveStorefrontLink(
  target: string | undefined,
  linkRef: LinkTargetRef | undefined,
  context: { cmsPages?: CmsPage[]; categories?: Category[]; products?: Product[] },
): ResolvedStorefrontRoute {
  if (linkRef) {
    switch (linkRef.type) {
      case 'system': {
        if (linkRef.refId === 'home') return { kind: 'home' };
        if (linkRef.refId === 'account') return { kind: 'account' };
        if (linkRef.refId === 'checkout') return { kind: 'checkout' };
        return { kind: 'catalog' };
      }
      case 'cms_page': {
        const byId = linkRef.refId ? context.cmsPages?.find((p) => p.id === linkRef.refId) : undefined;
        const slug = byId?.slug || linkRef.slug;
        if (slug) return { kind: 'cms', slug };
        break;
      }
      case 'category':
      case 'collection': {
        const byId = linkRef.refId ? context.categories?.find((c) => c.id === linkRef.refId) : undefined;
        return { kind: 'catalog', categoryId: byId?.id || linkRef.refId };
      }
      case 'product': {
        const byId = linkRef.refId ? context.products?.find((p) => p.id === linkRef.refId) : undefined;
        if (byId || linkRef.refId) return { kind: 'product', productId: byId?.id || linkRef.refId! };
        break;
      }
      case 'anchor': {
        if (linkRef.refId) return { kind: 'anchor', sectionId: linkRef.refId };
        break;
      }
      case 'external': {
        const safe = sanitizeExternalHref(linkRef.url || target || '');
        if (safe) return { kind: 'external', url: safe };
        break;
      }
    }
  }

  const t = (target || '').trim();
  if (!t || t === 'catalog' || t === '/catalog') return { kind: 'catalog' };
  if (t === 'home' || t === '/') return { kind: 'home' };
  if (t === 'account' || t === '/account') return { kind: 'account' };
  if (t === 'checkout' || t === '/checkout') return { kind: 'checkout' };
  if (t.startsWith('cms:')) return { kind: 'cms', slug: t.slice(4) };
  if (t.startsWith('page:')) {
    const pg = context.cmsPages?.find((p) => p.id === t.slice(5) || p.slug === t.slice(5));
    return pg ? { kind: 'cms', slug: pg.slug } : { kind: 'cms', slug: t.slice(5) };
  }
  if (t.startsWith('category:')) return { kind: 'catalog', categoryId: t.slice(9) };
  if (t.startsWith('product:')) return { kind: 'product', productId: t.slice(8) };
  if (t.startsWith('#')) return { kind: 'anchor', sectionId: t.slice(1) };
  if (/^https?:\/\//i.test(t) || /^mailto:/i.test(t) || /^tel:/i.test(t)) {
    const safe = sanitizeExternalHref(t);
    if (safe) return { kind: 'external', url: safe };
  }
  const matchedPage = context.cmsPages?.find((p) => p.slug === t);
  if (matchedPage) return { kind: 'cms', slug: matchedPage.slug };
  return { kind: 'catalog' };
}

export function sanitizeExternalHref(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
  if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(trimmed)) return trimmed;
  return '';
}

/**
 * Basic HTML sanitizer for custom rich-html blocks / CMS content:
 * strips script/iframe/object tags and inline event handlers.
 */
export function sanitizeRichHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[\s\S]*?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

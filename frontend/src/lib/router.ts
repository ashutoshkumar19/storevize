import type { AdminSection, AppView } from '../store/useAppStore';

const ADMIN_SECTIONS = new Set<AdminSection>([
  'overview',
  'catalog',
  'orders',
  'pos',
  'inventory',
  'customers',
  'marketing',
  'b2b',
  'themes',
  'domains',
  'markets',
  'connectors',
  'integrations',
  'industry',
  'settings',
]);

export function viewToPath(view: AppView): string {
  switch (view.name) {
    case 'landing':
      return '/';
    case 'auth':
      if (view.mode === 'register') return '/register';
      if (view.mode === 'reset-confirm') {
        return view.resetToken
          ? `/reset-password?resetToken=${encodeURIComponent(view.resetToken)}`
          : '/reset-password';
      }
      return '/login';
    case 'onboarding':
      return '/create-store';
    case 'admin': {
      const slugPart = view.storeSlug ? `/${encodeURIComponent(view.storeSlug)}` : '';
      return view.section === 'overview' ? `/admin${slugPart}` : `/admin${slugPart}/${view.section}`;
    }
    case 'platform':
      return '/platform';
    case 'docs':
      return view.chapterId ? `/docs/${encodeURIComponent(view.chapterId)}` : '/docs';
    case 'storefront':
      return `/s/${encodeURIComponent(view.slug)}`;
  }
}

export function parsePathToView(pathname: string, search: string): AppView {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  // Legacy query-param deep links
  const resetToken = params.get('resetToken');
  if (resetToken || clean === '/reset-password') {
    return { name: 'auth', mode: 'reset-confirm', resetToken: resetToken || undefined };
  }
  const docsParam = params.get('docs');
  if (docsParam !== null) {
    return { name: 'docs', chapterId: docsParam === '1' || docsParam === '' ? undefined : docsParam };
  }
  const storeParam = params.get('store');
  if (storeParam) {
    return { name: 'storefront', slug: storeParam };
  }

  if (clean === '/' || clean === '') {
    return { name: 'landing' };
  }
  if (clean === '/login') {
    return { name: 'auth', mode: 'login' };
  }
  if (clean === '/register') {
    return { name: 'auth', mode: 'register' };
  }
  if (clean === '/create-store' || clean === '/onboarding') {
    return { name: 'onboarding' };
  }
  if (clean === '/platform') {
    return { name: 'platform' };
  }
  if (clean === '/docs' || clean.startsWith('/docs/')) {
    const chapter = clean.slice('/docs'.length).replace(/^\/+/, '');
    return { name: 'docs', chapterId: chapter ? decodeURIComponent(chapter) : undefined };
  }
  if (clean === '/admin' || clean.startsWith('/admin/')) {
    const parts = clean.slice('/admin'.length).replace(/^\/+/, '').split('/').filter(Boolean);
    if (parts.length === 0) {
      return { name: 'admin', section: 'overview' };
    }
    if (parts.length === 1) {
      const p0 = decodeURIComponent(parts[0]);
      if (ADMIN_SECTIONS.has(p0 as AdminSection)) {
        return { name: 'admin', section: p0 as AdminSection };
      }
      return { name: 'admin', section: 'overview', storeSlug: p0 };
    }
    const storeSlug = decodeURIComponent(parts[0]);
    const rawSection = decodeURIComponent(parts[1]) as AdminSection;
    const section = ADMIN_SECTIONS.has(rawSection) ? rawSection : 'overview';
    return { name: 'admin', section, storeSlug };
  }
  if (clean.startsWith('/s/')) {
    const slug = clean.slice('/s/'.length).split('/')[0];
    if (slug) return { name: 'storefront', slug: decodeURIComponent(slug) };
  }

  return { name: 'landing' };
}

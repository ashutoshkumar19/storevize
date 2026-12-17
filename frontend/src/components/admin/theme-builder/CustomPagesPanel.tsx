import { ArrowDown, ArrowUp, FileText, Globe, Layers, Plus, Save, Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import { apiRequest } from '../../../lib/api';
import type { Category, CmsPage, PagePlacementLocation, PageSection, PageSectionType, Product, Store } from '../../../../../shared/types';
import { useAppStore } from '../../../store/useAppStore';
import { LinkMentionInput } from './LinkMentionInput';

const PLACEMENT_OPTIONS: { id: PagePlacementLocation; label: string; group: string }[] = [
  { id: 'header', label: 'Header Navigation Bar', group: 'Navigation' },
  { id: 'footer_shop', label: 'Footer — Storefront Column', group: 'Footer' },
  { id: 'footer_company', label: 'Footer — Company Column', group: 'Footer' },
  { id: 'footer_support', label: 'Footer — Support Column', group: 'Footer' },
  { id: 'pdp_tab', label: 'Product Page — Info Tab', group: 'Commerce' },
  { id: 'pdp_callout', label: 'Product Page — Policy Badge', group: 'Commerce' },
  { id: 'checkout_notice', label: 'Checkout — Policy Footer Link', group: 'Commerce' },
  { id: 'announcement', label: 'Announcement Strip Reference', group: 'Navigation' },
];

const BLOCK_TYPES: { type: PageSectionType; label: string }[] = [
  { type: 'hero', label: 'Hero Banner' },
  { type: 'editorial-story', label: 'Editorial / Split Story' },
  { type: 'featured-products', label: 'Product Grid' },
  { type: 'faq-accordion', label: 'FAQ / Policy Accordion' },
  { type: 'rich-html', label: 'Rich HTML / Notice Block' },
  { type: 'newsletter', label: 'Newsletter Capture' },
];

export function CustomPagesPanel({
  store,
  cmsPages,
  categories,
  products,
  onPagesChanged,
}: {
  store: Store;
  cmsPages: CmsPage[];
  categories: Category[];
  products: Product[];
  onPagesChanged: (nextPages: CmsPage[]) => void;
}) {
  const { pushToast } = useAppStore();
  const [selectedId, setSelectedId] = useState<string | null>(cmsPages[0]?.id ?? null);
  const [draft, setDraft] = useState<Partial<CmsPage>>(() =>
    cmsPages[0]
      ? structuredClone(cmsPages[0])
      : {
          title: 'Return Policy',
          slug: 'return-policy',
          kind: 'policy',
          status: 'published',
          content: 'Items may be returned within 30 days of delivery in original condition.',
          blocks: [],
          placements: ['footer_support', 'pdp_callout', 'checkout_notice'],
          layoutSettings: { containerWidth: 'standard', showHeader: true, showFooter: true, showBreadcrumb: true },
        },
  );
  const [saving, setSaving] = useState(false);

  const selectPage = (pg: CmsPage) => {
    setSelectedId(pg.id);
    setDraft(structuredClone(pg));
  };

  const startNewPage = () => {
    setSelectedId(null);
    setDraft({
      title: 'New Custom Page',
      slug: `page-${Date.now().toString(36)}`,
      kind: 'page',
      status: 'published',
      content: '',
      blocks: [],
      placements: ['footer_company'],
      layoutSettings: { containerWidth: 'standard', showHeader: true, showFooter: true, showBreadcrumb: true },
      seoTitle: '',
      seoDescription: '',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title?.trim()) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ page: CmsPage }>(`/stores/${store.id}/growth/cms`, {
        method: 'POST',
        body: JSON.stringify(draft),
      });
      const exists = cmsPages.some((p) => p.id === res.page.id);
      const next = exists ? cmsPages.map((p) => (p.id === res.page.id ? res.page : p)) : [res.page, ...cmsPages];
      onPagesChanged(next);
      setSelectedId(res.page.id);
      setDraft(structuredClone(res.page));
      pushToast('success', `Saved page "/pages/${res.page.slug}" with ${res.page.placements?.length ?? 0} placement(s).`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to save page.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (pg: CmsPage) => {
    await apiRequest(`/stores/${store.id}/growth/cms/${pg.id}`, { method: 'DELETE' });
    const next = cmsPages.filter((p) => p.id !== pg.id);
    onPagesChanged(next);
    if (selectedId === pg.id) {
      if (next[0]) selectPage(next[0]);
      else startNewPage();
    }
    pushToast('info', `Deleted page "${pg.title}".`);
  };

  const togglePlacement = (loc: PagePlacementLocation) => {
    const curr = draft.placements ?? [];
    const next = curr.includes(loc) ? curr.filter((x) => x !== loc) : [...curr, loc];
    setDraft({ ...draft, placements: next });
  };

  const blocks = draft.blocks ?? [];

  const addBlock = (type: PageSectionType) => {
    const blk: PageSection = {
      id: `blk_${Date.now().toString(36)}`,
      type,
      visible: true,
      title: `${type.replace(/-/g, ' ')} Heading`,
      subtitle: 'Configure section subtitle, CTA destination via @, or body copy.',
      ctaLabel: type === 'hero' ? 'Shop Now' : undefined,
      ctaTarget: type === 'hero' ? 'catalog' : undefined,
    };
    setDraft({ ...draft, blocks: [...blocks, blk] });
  };

  const moveBlock = (idx: number, dir: -1 | 1) => {
    const next = [...blocks];
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= next.length) return;
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    setDraft({ ...draft, blocks: next });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Unlimited Custom Pages List */}
      <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-[#1875F0]" />
              Storefront Pages ({cmsPages.length})
            </h3>
            <p className="text-[11px] text-slate-500">Create unlimited custom, policy, or landing pages.</p>
          </div>
          <button
            type="button"
            onClick={startNewPage}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[#1875F0] text-white rounded-md"
          >
            <Plus className="w-3.5 h-3.5" />
            New Page
          </button>
        </div>

        <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
          {cmsPages.map((pg) => {
            const active = selectedId === pg.id;
            return (
              <div
                key={pg.id}
                className={`p-2.5 rounded-md border flex items-center justify-between gap-2 cursor-pointer ${
                  active ? 'border-[#1875F0] bg-[#F4F8FF] dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                }`}
                onClick={() => selectPage(pg)}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{pg.title}</div>
                  <div className="text-[10px] font-mono-tabular text-slate-500 truncate">
                    /pages/{pg.slug} · {pg.kind} · {pg.placements?.length ?? 0} placements
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDelete(pg);
                  }}
                  className="p-1 text-slate-400 hover:text-rose-600 shrink-0"
                  title="Delete page"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Page Editor, Layout, Placements & Section Blocks */}
      <form onSubmit={handleSave} className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-semibold">{selectedId ? `Editing: ${draft.title}` : 'Create Custom Storefront Page'}</h3>
            <p className="text-[11px] text-slate-500">Accessible anywhere via `@` link autocomplete and multi-location placements.</p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-[#1875F0] hover:bg-[#1261C9] text-white rounded-md"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Page'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <div className="sm:col-span-2">
            <label className="block font-medium mb-1">Page Title</label>
            <input
              required
              value={draft.title || ''}
              onChange={(e) => {
                const title = e.target.value;
                setDraft({
                  ...draft,
                  title,
                  ...(!selectedId ? { slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') } : {}),
                });
              }}
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">URL Slug</label>
            <input
              required
              value={draft.slug || ''}
              onChange={(e) => setDraft({ ...draft, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })}
              className="w-full px-3 py-2 font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">Type / Status</label>
            <div className="flex gap-1.5">
              <select
                value={draft.kind || 'page'}
                onChange={(e) => setDraft({ ...draft, kind: e.target.value as CmsPage['kind'] })}
                className="w-1/2 px-2 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              >
                <option value="page">Page</option>
                <option value="policy">Policy</option>
                <option value="landing">Landing</option>
                <option value="blog">Journal</option>
              </select>
              <select
                value={draft.status || 'published'}
                onChange={(e) => setDraft({ ...draft, status: e.target.value as CmsPage['status'] })}
                className="w-1/2 px-2 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              >
                <option value="published">Live</option>
                <option value="draft">Draft</option>
              </select>
            </div>
          </div>
        </div>

        {/* Multi-Location Placement Matrix */}
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
          <div className="font-semibold flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-[#1875F0]" />
            Where should this page appear across the storefront?
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {PLACEMENT_OPTIONS.map((opt) => {
              const checked = (draft.placements ?? []).includes(opt.id);
              return (
                <label key={opt.id} className="flex items-center gap-2 p-2 rounded border border-slate-200 dark:border-slate-800 cursor-pointer">
                  <input type="checkbox" checked={checked} onChange={() => togglePlacement(opt.id)} />
                  <span>{opt.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Page Layout Settings */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Container Width</label>
            <select
              value={draft.layoutSettings?.containerWidth || 'standard'}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  layoutSettings: { ...draft.layoutSettings, containerWidth: e.target.value as 'narrow' | 'standard' | 'wide' | 'full' },
                })
              }
              className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            >
              <option value="narrow">Narrow (Editorial)</option>
              <option value="standard">Standard</option>
              <option value="wide">Wide</option>
              <option value="full">Full Bleed</option>
            </select>
          </div>
          <label className="flex items-center gap-2 pt-5 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.layoutSettings?.showBreadcrumb !== false}
              onChange={(e) =>
                setDraft({ ...draft, layoutSettings: { ...draft.layoutSettings, showBreadcrumb: e.target.checked } })
              }
            />
            Show Back Breadcrumb
          </label>
        </div>

        <div className="text-xs">
          <label className="block font-medium mb-1">Page Body Copy</label>
          <textarea
            rows={4}
            value={draft.content || ''}
            onChange={(e) => setDraft({ ...draft, content: e.target.value })}
            placeholder="Write policy text, editorial copy, or embed structured section blocks below..."
            className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
          />
        </div>

        {/* Modular Section Blocks inside Custom Page */}
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#1875F0]" />
              Page Section Blocks ({blocks.length})
            </span>
            <div className="flex flex-wrap gap-1">
              {BLOCK_TYPES.map((bt) => (
                <button
                  key={bt.type}
                  type="button"
                  onClick={() => addBlock(bt.type)}
                  className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:border-[#1875F0]"
                >
                  + {bt.label}
                </button>
              ))}
            </div>
          </div>

          {blocks.map((blk, idx) => (
            <div key={blk.id} className="p-3 rounded border border-slate-200 dark:border-slate-800 space-y-2 bg-slate-50/50 dark:bg-slate-950/50">
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase text-[#1875F0]">{blk.type}</span>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => moveBlock(idx, -1)} className="p-1"><ArrowUp className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={() => moveBlock(idx, 1)} className="p-1"><ArrowDown className="w-3.5 h-3.5" /></button>
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, blocks: blocks.filter((_, i) => i !== idx) })}
                    className="p-1 text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  value={blk.title}
                  onChange={(e) =>
                    setDraft({ ...draft, blocks: blocks.map((b, i) => (i === idx ? { ...b, title: e.target.value } : b)) })
                  }
                  placeholder="Section title"
                  className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <LinkMentionInput
                  value={blk.ctaTarget || ''}
                  linkRef={blk.ctaLinkRef}
                  onChange={(target, linkRef) =>
                    setDraft({
                      ...draft,
                      blocks: blocks.map((b, i) => (i === idx ? { ...b, ctaTarget: target, ctaLinkRef: linkRef } : b)),
                    })
                  }
                  cmsPages={cmsPages}
                  categories={categories}
                  products={products}
                  placeholder="CTA target (type @ to pick)"
                />
              </div>
              <textarea
                rows={2}
                value={blk.subtitle}
                onChange={(e) =>
                  setDraft({ ...draft, blocks: blocks.map((b, i) => (i === idx ? { ...b, subtitle: e.target.value } : b)) })
                }
                placeholder="Section subtitle / copy"
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          ))}
        </div>
      </form>
    </div>
  );
}

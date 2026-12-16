import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  GripVertical,
  History,
  Maximize2,
  Minimize2,
  Monitor,
  Plus,
  Save,
  Search,
  Smartphone,
  Tablet,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { SectionHeader } from '../../components/ui/Primitives';
import { apiRequest, getStorefrontLaunchUrl, uploadStoreImage } from '../../lib/api';
import { THEME_HERO_LAYOUTS, THEME_INDUSTRY_GROUPS } from '../../../../shared/theme-catalog';
import type { PageSection, PageSectionType, Store, ThemeConfig, ThemeId, UiLibraryId } from '../../../../shared/types';
import { useAppStore } from '../../store/useAppStore';
import { StorefrontEngine } from '../storefront/StorefrontEngine';
import { ALL_THEMES_ALPHABETICAL, UI_LIBRARIES, UI_LIBRARY_MAP } from '../storefront/theme-definitions';

const SECTION_TEMPLATES: { type: PageSectionType; label: string; defaultTitle: string; defaultSubtitle: string }[] = [
  {
    type: 'promo-banner',
    label: 'Announcement / Promo Strip',
    defaultTitle: 'Complimentary Studio Shipping Over $200',
    defaultSubtitle: 'Applies automatically at checkout for domestic orders.',
  },
  {
    type: 'hero',
    label: 'Editorial Hero',
    defaultTitle: 'Objects Crafted for Quiet Spaces',
    defaultSubtitle: 'Architectural lighting, raw textiles, and tactile tableware.',
  },
  {
    type: 'featured-products',
    label: 'Featured Catalog Grid',
    defaultTitle: 'Curated Selection',
    defaultSubtitle: 'Direct from our studio catalog with live inventory sync.',
  },
  {
    type: 'collection-grid',
    label: 'Category Collection Rail',
    defaultTitle: 'Browse by Category',
    defaultSubtitle: 'Organized collections for seamless storefront discovery.',
  },
  {
    type: 'editorial-story',
    label: 'Brand Craft Story',
    defaultTitle: 'Material Provenance & Longevity',
    defaultSubtitle: 'Behind the Workshop',
  },
  {
    type: 'testimonials',
    label: 'Customer Testimonials',
    defaultTitle: 'Trusted by Studios & Collectors',
    defaultSubtitle: 'Verified feedback from residential and trade buyers.',
  },
  {
    type: 'newsletter',
    label: 'Newsletter Capture',
    defaultTitle: 'Studio Dispatches',
    defaultSubtitle: 'Receive small-batch edition releases and seasonal notes.',
  },
];

export function ThemeBuilderSection({ store, onStoreUpdated }: { store: Store; onStoreUpdated: (s: Store) => void }) {
  const { setView, pushToast } = useAppStore();
  const [config, setConfig] = useState<ThemeConfig | null>(null);
  const [publishedThemeId, setPublishedThemeId] = useState<ThemeId | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [switchingTheme, setSwitchingTheme] = useState<ThemeId | null>(null);
  const [activeTab, setActiveTab] = useState<'themes' | 'uilib' | 'builder' | 'tokens'>('themes');
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [showPreview, setShowPreview] = useState(true);
  const [previewFullscreen, setPreviewFullscreen] = useState(false);
  const [themeSearch, setThemeSearch] = useState('');
  const [industryFilter, setIndustryFilter] = useState<string>('All');
  const [modeFilter, setModeFilter] = useState<'all' | 'light' | 'dark'>('all');
  const [layoutFilter, setLayoutFilter] = useState<string>('all');
  const [themePage, setThemePage] = useState(1);
  const [uiLibPage, setUiLibPage] = useState(1);
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const ITEMS_PER_PAGE = 6;

  const loadTheme = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ themeConfig: ThemeConfig }>(`/stores/${store.id}/growth/theme`);
      setConfig(res.themeConfig);
      setPublishedThemeId(res.themeConfig.themeId);
      setSelectedSectionId(res.themeConfig.sections[0]?.id ?? null);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to load theme configuration.');
    } finally {
      setLoading(false);
    }
  }, [store.id, pushToast]);

  useEffect(() => {
    void loadTheme();
  }, [loadTheme]);

  const handleSwitchTheme = (themeId: ThemeId) => {
    if (!config) return;
    const def = ALL_THEMES_ALPHABETICAL.find((t) => t.id === themeId);
    if (!def) return;
    setSwitchingTheme(themeId);
    setConfig({
      ...config,
      themeId,
      primaryColor: def.previewSwatches[1] || config.primaryColor,
      accentColor: def.previewSwatches[2] || config.accentColor,
      backgroundColor: def.previewSwatches[0] || config.backgroundColor,
      announcementText: def.announcementText || config.announcementText,
    });
    setSwitchingTheme(null);
    pushToast(
      'info',
      `Previewing "${def.name}". Click "Publish Changes" to push this theme to your live storefront.`,
    );
  };

  const handleSelectUiLibrary = (uiLibrary: UiLibraryId) => {
    if (!config) return;
    setConfig({ ...config, uiLibrary });
    pushToast(
      'info',
      `Previewing ${UI_LIBRARY_MAP[uiLibrary].name}. Click "Publish Changes" to update your live storefront.`,
    );
  };

  const handleSaveTheme = async () => {
    if (!config) return;
    setSaving(true);
    try {
      if (publishedThemeId && config.themeId !== publishedThemeId) {
        await apiRequest<{ themeConfig: ThemeConfig }>(`/stores/${store.id}/growth/theme/switch`, {
          method: 'POST',
          body: JSON.stringify({ themeId: config.themeId, uiLibrary: config.uiLibrary ?? 'native' }),
        });
      }
      const res = await apiRequest<{ themeConfig: ThemeConfig }>(`/stores/${store.id}/growth/theme`, {
        method: 'PATCH',
        body: JSON.stringify({
          uiLibrary: config.uiLibrary ?? 'native',
          primaryColor: config.primaryColor,
          accentColor: config.accentColor,
          buttonRadius: config.buttonRadius,
          cardStyle: config.cardStyle,
          headerStyle: config.headerStyle,
          showAnnouncement: config.showAnnouncement,
          announcementText: config.announcementText,
          sections: config.sections,
        }),
      });
      setConfig(res.themeConfig);
      setPublishedThemeId(res.themeConfig.themeId);
      onStoreUpdated({ ...store, activeThemeId: res.themeConfig.themeId });
      pushToast('success', 'Storefront layout, UI component library & design tokens published.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to publish theme.');
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreSnapshot = async () => {
    try {
      const res = await apiRequest<{ themeConfig: ThemeConfig }>(`/stores/${store.id}/growth/theme/restore`, {
        method: 'POST',
        body: JSON.stringify({ index: 0 }),
      });
      setConfig(res.themeConfig);
      onStoreUpdated({ ...store, activeThemeId: res.themeConfig.themeId });
      pushToast('success', 'Restored previous storefront snapshot.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'No snapshot available.');
    }
  };

  const moveSection = (index: number, dir: -1 | 1) => {
    if (!config) return;
    const nextIdx = index + dir;
    if (nextIdx < 0 || nextIdx >= config.sections.length) return;
    const nextSections = [...config.sections];
    const [moved] = nextSections.splice(index, 1);
    nextSections.splice(nextIdx, 0, moved);
    setConfig({ ...config, sections: nextSections });
  };

  const reorderSection = (fromIdx: number, toIdx: number) => {
    if (!config || fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    const nextSections = [...config.sections];
    const [moved] = nextSections.splice(fromIdx, 1);
    nextSections.splice(toIdx, 0, moved);
    setConfig({ ...config, sections: nextSections });
  };

  const duplicateSection = (id: string) => {
    if (!config) return;
    const idx = config.sections.findIndex((s) => s.id === id);
    if (idx === -1) return;
    const src = config.sections[idx];
    const copy: PageSection = {
      ...structuredClone(src),
      id: `sec_${Date.now().toString(36)}`,
      title: `${src.title} (Copy)`,
    };
    const nextSections = [...config.sections];
    nextSections.splice(idx + 1, 0, copy);
    setConfig({ ...config, sections: nextSections });
    setSelectedSectionId(copy.id);
  };

  const toggleSectionVisibility = (id: string) => {
    if (!config) return;
    setConfig({
      ...config,
      sections: config.sections.map((s) => (s.id === id ? { ...s, visible: !s.visible } : s)),
    });
  };

  const removeSection = (id: string) => {
    if (!config) return;
    setConfig({
      ...config,
      sections: config.sections.filter((s) => s.id !== id),
    });
    if (selectedSectionId === id) setSelectedSectionId(null);
  };

  const addSection = (tpl: (typeof SECTION_TEMPLATES)[number]) => {
    if (!config) return;
    const next: PageSection = {
      id: `sec_${Date.now().toString(36)}`,
      type: tpl.type,
      visible: true,
      title: tpl.defaultTitle,
      subtitle: tpl.defaultSubtitle,
      ctaLabel: 'Explore Catalog',
      body: 'Crafted directly for modern independent merchants with strict separation between visual layout and commerce records.',
    };
    setConfig({ ...config, sections: [...config.sections, next] });
    setSelectedSectionId(next.id);
  };

  const updateSelectedSection = (patch: Partial<PageSection>) => {
    if (!config || !selectedSectionId) return;
    setConfig({
      ...config,
      sections: config.sections.map((s) => (s.id === selectedSectionId ? { ...s, ...patch } : s)),
    });
  };

  if (loading || !config) {
    return <div className="py-12 text-sm text-[#5C6B7A] dark:text-slate-400">Loading Theme Studio…</div>;
  }

  const selectedSection = config.sections.find((s) => s.id === selectedSectionId) ?? null;

  return (
    <div className="space-y-6">
      <SectionHeader
        title={`Instant Site & Theme Studio (${ALL_THEMES_ALPHABETICAL.length} Themes)`}
        description={`Switch between ${ALL_THEMES_ALPHABETICAL.length} storefront themes (sorted A–Z) and ${UI_LIBRARIES.length} UI component libraries (Ant Design, Bootstrap, Chakra UI, DaisyUI, HeroUI, Mantine, Material UI, shadcn/ui) without touching products, orders, or customers.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {config.previousSnapshots.length > 0 && (
              <button
                type="button"
                onClick={() => void handleRestoreSnapshot()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#1C2532] dark:text-slate-200 hover:bg-[#F4F6F9] dark:hover:bg-slate-800"
              >
                <History className="w-3.5 h-3.5" /> Restore Snapshot ({config.previousSnapshots.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setView({ name: 'admin', section: 'domains' })}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#1C2532] dark:text-slate-200 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-[#1875F0]" /> Domains & DNS
            </button>
            <button
              type="button"
              onClick={() => window.open(getStorefrontLaunchUrl(store.slug, store.customDomain), '_blank', 'noopener')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#1C2532] dark:text-slate-200 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Open Storefront (New Tab)
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveTheme()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#1875F0] hover:bg-[#1261C9] text-white transition-colors disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" /> {saving ? 'Publishing…' : 'Publish Changes'}
            </button>
          </div>
        }
      />

      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DCE3EC] dark:border-slate-800 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['themes', `Theme Gallery (${ALL_THEMES_ALPHABETICAL.length})`],
              ['uilib', `UI Component Libraries (${UI_LIBRARIES.length})`],
              ['builder', `Page Sections (${config.sections.length})`],
              ['tokens', 'Design Tokens & Banner'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition ${
                activeTab === id
                  ? 'bg-[#1875F0] text-white'
                  : 'text-[#5C6B7A] dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreview((p) => !p)}
            className="text-xs font-semibold text-[#1875F0] hover:underline mr-2"
          >
            {showPreview ? 'Hide Live Preview' : 'Show Live Preview'}
          </button>
          {showPreview && (
            <div className="inline-flex items-center rounded-md border border-[#CBD5E1] dark:border-slate-700 p-0.5 bg-white dark:bg-slate-900">
              {(
                [
                  ['desktop', Monitor, 'Desktop'],
                  ['tablet', Tablet, 'Tablet'],
                  ['mobile', Smartphone, 'Mobile'],
                ] as const
              ).map(([vp, Icon, title]) => (
                <button
                  key={vp}
                  type="button"
                  title={title}
                  onClick={() => setViewport(vp)}
                  className={`p-1.5 rounded ${
                    viewport === vp
                      ? 'bg-[#1875F0] text-white'
                      : 'text-[#5C6B7A] hover:text-[#1C2532] dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* TAB 1: 100 DISTINCT THEMES GALLERY (SORTED ALPHABETICALLY A–Z) */}
      {activeTab === 'themes' && (() => {
        const filteredThemes = ALL_THEMES_ALPHABETICAL.filter((t) => {
          const matchesGroup = industryFilter === 'All' || t.industryGroup === industryFilter;
          const matchesMode = modeFilter === 'all' || (modeFilter === 'dark' ? t.isDark : !t.isDark);
          const matchesLayout = layoutFilter === 'all' || t.heroLayout === layoutFilter;
          const q = themeSearch.trim().toLowerCase();
          const matchesQ =
            !q ||
            `${t.name} ${t.category} ${t.tagline} ${t.industryGroup} ${t.heroLayout} ${t.cardVariant}`
              .toLowerCase()
              .includes(q);
          return matchesGroup && matchesMode && matchesLayout && matchesQ;
        });
        const totalThemePages = Math.max(1, Math.ceil(filteredThemes.length / ITEMS_PER_PAGE));
        const safeThemePage = Math.min(themePage, totalThemePages);
        const pagedThemes = filteredThemes.slice((safeThemePage - 1) * ITEMS_PER_PAGE, safeThemePage * ITEMS_PER_PAGE);

        return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {THEME_INDUSTRY_GROUPS.map((group) => (
                <button
                  key={group}
                  type="button"
                  onClick={() => { setIndustryFilter(group); setThemePage(1); }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition whitespace-nowrap ${
                    industryFilter === group
                      ? 'bg-[#1875F0] text-white border-[#1875F0]'
                      : 'bg-white dark:bg-slate-900 text-[#5C6B7A] dark:text-slate-300 border-[#DCE3EC] dark:border-slate-800 hover:border-[#1875F0]'
                  }`}
                >
                  {group}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
              <div className="inline-flex rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-xs">
                {(['all', 'light', 'dark'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => { setModeFilter(m); setThemePage(1); }}
                    className={`px-2.5 py-1 rounded capitalize font-medium transition ${
                      modeFilter === m
                        ? 'bg-[#1875F0] text-white'
                        : 'text-[#5C6B7A] dark:text-slate-300 hover:text-[#1C2532]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <select
                aria-label="Filter by hero layout"
                value={layoutFilter}
                onChange={(e) => { setLayoutFilter(e.target.value); setThemePage(1); }}
                className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded-md text-[#1C2532] dark:text-slate-200"
              >
                <option value="all">All 16 Layouts</option>
                {THEME_HERO_LAYOUTS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={themeSearch}
                  onChange={(e) => { setThemeSearch(e.target.value); setThemePage(1); }}
                  placeholder={`Search ${ALL_THEMES_ALPHABETICAL.length} themes (A–Z)...`}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded-md"
                />
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C6B7A] dark:text-slate-400">
            <p>
              Showing <strong className="text-[#1C2532] dark:text-slate-200 font-mono-tabular">{pagedThemes.length}</strong> of{' '}
              <strong className="text-[#1C2532] dark:text-slate-200 font-mono-tabular">{filteredThemes.length}</strong> themes · Page{' '}
              <span className="font-mono-tabular">{safeThemePage}</span> of <span className="font-mono-tabular">{totalThemePages}</span>
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safeThemePage <= 1}
                onClick={() => setThemePage(safeThemePage - 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#1C2532] dark:text-slate-200 disabled:opacity-40 hover:bg-[#F4F6F9] dark:hover:bg-slate-800"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={safeThemePage >= totalThemePages}
                onClick={() => setThemePage(safeThemePage + 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#1C2532] dark:text-slate-200 disabled:opacity-40 hover:bg-[#F4F6F9] dark:hover:bg-slate-800"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {pagedThemes.map((t) => {
              const isActive = config.themeId === t.id;
              return (
                <div
                  key={t.id}
                className={`rounded-lg border p-5 flex flex-col justify-between transition ${
                  isActive
                    ? 'border-[#1875F0] bg-[#F4F8FF] dark:bg-blue-950/20 ring-1 ring-[#1875F0]/30'
                    : 'border-[#DCE3EC] dark:border-slate-800 bg-white dark:bg-slate-900'
                }`}
              >
                <div>
                  {/* Miniature Architectural Swatch Preview */}
                  <div
                    className="h-24 rounded-lg border border-black/10 p-3 flex flex-col justify-between mb-4"
                    style={{ backgroundColor: t.previewSwatches[0] }}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`${t.headingFont} text-sm font-semibold`}
                        style={{ color: t.isDark ? '#F1F5F9' : t.previewSwatches[1] }}
                      >
                        {t.name}
                      </span>
                      <div className="flex items-center gap-1">
                        {t.previewSwatches.map((hex, i) => (
                          <span
                            key={i}
                            className="w-3 h-3 rounded-full border border-black/20"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {[0, 1, 2].map((b) => (
                        <div
                          key={b}
                          className="h-7 rounded-sm opacity-85"
                          style={{
                            backgroundColor: b === 0 ? t.previewSwatches[2] : t.isDark ? '#1E293B' : '#E7E5E4',
                          }}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-[11px] uppercase tracking-wider text-[#5C6B7A] dark:text-slate-400">{t.category}</p>
                  <h3 className="text-base font-semibold text-[#1C2532] dark:text-white mt-0.5">{t.name}</h3>
                  <p className="text-xs text-[#5C6B7A] dark:text-slate-400 mt-1.5 leading-relaxed">{t.tagline}</p>
                </div>

                <div className="mt-5 pt-4 border-t border-[#DCE3EC] dark:border-slate-800 flex items-center justify-between gap-3">
                  {isActive ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1875F0] shrink-0 whitespace-nowrap">
                      <Check className="w-3.5 h-3.5" /> Active Theme
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={switchingTheme !== null}
                      onClick={() => void handleSwitchTheme(t.id)}
                      className="px-3.5 py-1.5 text-xs font-semibold rounded-md border border-[#1875F0] text-[#1875F0] hover:bg-[#1875F0] hover:text-white transition-colors disabled:opacity-50 shrink-0 whitespace-nowrap"
                    >
                      {switchingTheme === t.id ? 'Activating…' : 'Activate Theme'}
                    </button>
                  )}
                  <span
                    title={`${t.heroLayout} · ${t.cardVariant}`}
                    className="text-[11px] font-mono-tabular text-[#5C6B7A] dark:text-slate-400 truncate min-w-0 text-right"
                  >
                    {t.heroLayout} · {t.cardVariant}
                  </span>
                </div>
                </div>
              );
            })}
          </div>
        </div>
        );
      })()}

      {/* TAB 1B: STOREFRONT UI COMPONENT LIBRARIES (9 LIBRARIES, PAGINATED 6 PER PAGE) */}
      {activeTab === 'uilib' && (() => {
        const totalUiPages = Math.max(1, Math.ceil(UI_LIBRARIES.length / ITEMS_PER_PAGE));
        const safeUiPage = Math.min(uiLibPage, totalUiPages);
        const pagedUiLibs = UI_LIBRARIES.slice((safeUiPage - 1) * ITEMS_PER_PAGE, safeUiPage * ITEMS_PER_PAGE);
        return (
        <div className="space-y-4">
          <div className="rounded-lg border border-[#DCE3EC] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#1C2532] dark:text-white">
                Storefront Component Library Engine
              </h3>
              <p className="text-xs text-[#5C6B7A] dark:text-slate-400 mt-0.5">
                Choose the UI design system used to render all storefront buttons, inputs, cards, headers, steppers, drawers, and modals alongside your active theme.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono-tabular text-[#1875F0] font-semibold">
                Active: {UI_LIBRARY_MAP[config.uiLibrary ?? 'native'].name} ({UI_LIBRARY_MAP[config.uiLibrary ?? 'native'].version})
              </span>
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  disabled={safeUiPage <= 1}
                  onClick={() => setUiLibPage(safeUiPage - 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#1C2532] dark:text-slate-200 disabled:opacity-40 hover:bg-[#F4F6F9] dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <span className="font-mono-tabular text-[#5C6B7A] dark:text-slate-400 px-1">
                  {safeUiPage}/{totalUiPages}
                </span>
                <button
                  type="button"
                  disabled={safeUiPage >= totalUiPages}
                  onClick={() => setUiLibPage(safeUiPage + 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#1C2532] dark:text-slate-200 disabled:opacity-40 hover:bg-[#F4F6F9] dark:hover:bg-slate-800"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {pagedUiLibs.map((lib) => {
              const isSelected = (config.uiLibrary ?? 'native') === lib.id;
              return (
                <div
                  key={lib.id}
                  className={`rounded-lg border p-5 flex flex-col justify-between transition ${
                    isSelected
                      ? 'border-[#1875F0] bg-[#F4F8FF] dark:bg-blue-950/20 ring-1 ring-[#1875F0]/30'
                      : 'border-[#DCE3EC] dark:border-slate-800 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div>
                    {/* Mini Live Component Specimen */}
                    <div className="rounded-md bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 p-3.5 mb-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="px-3 py-1 text-[11px] font-semibold text-white inline-block"
                          style={{
                            backgroundColor: lib.accentSample,
                            borderRadius: lib.previewRadius,
                            boxShadow: lib.previewShadow,
                          }}
                        >
                          Add to Bag
                        </span>
                        <span
                          className="px-2.5 py-1 text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900"
                          style={{
                            borderRadius: lib.previewRadius,
                            border: lib.previewBorder,
                          }}
                        >
                          Search…
                        </span>
                      </div>
                      <div
                        className="h-7 bg-white dark:bg-slate-900 px-2.5 flex items-center justify-between text-[10px] text-slate-500"
                        style={{
                          borderRadius: lib.previewRadius === '9999px' ? '14px' : lib.previewRadius,
                          border: lib.previewBorder,
                          boxShadow: lib.previewShadow,
                        }}
                      >
                        <span>Product Card Surface</span>
                        <span className="font-mono-tabular font-semibold" style={{ color: lib.accentSample }}>
                          v{lib.version}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-base font-semibold text-[#1C2532] dark:text-white">{lib.name}</h3>
                      <span className="text-[11px] font-mono-tabular text-[#5C6B7A] dark:text-slate-400">
                        {lib.badge} · {lib.version}
                      </span>
                    </div>
                    <p className="text-xs text-[#5C6B7A] dark:text-slate-400 mt-1.5 leading-relaxed">{lib.summary}</p>
                    <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400 mt-2.5 font-mono-tabular">
                      {lib.characteristics.join(' · ')}
                    </p>
                  </div>

                  <div className="mt-5 pt-4 border-t border-[#DCE3EC] dark:border-slate-800 flex items-center justify-between">
                    {isSelected ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1875F0]">
                        <Check className="w-3.5 h-3.5" /> Active UI Library
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleSelectUiLibrary(lib.id)}
                        className="px-3.5 py-1.5 text-xs font-semibold rounded-md border border-[#1875F0] text-[#1875F0] hover:bg-[#1875F0] hover:text-white transition-colors disabled:opacity-50"
                      >
                        Apply {lib.name}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setConfig({ ...config, uiLibrary: lib.id })}
                      className="text-xs text-[#5C6B7A] hover:text-[#1875F0] hover:underline"
                    >
                      Preview Only
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        );
      })()}

      {/* TAB 2: VISUAL SECTION PAGE BUILDER */}
      {activeTab === 'builder' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-lg border border-[#DCE3EC] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5C6B7A] dark:text-slate-400 mb-2">
                Homepage Section Stack (Drag or Reorder)
              </p>
              {config.sections.map((sec, idx) => (
                <div
                  key={sec.id}
                  draggable
                  onDragStart={() => setDraggedIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (draggedIdx !== null) reorderSection(draggedIdx, idx);
                    setDraggedIdx(null);
                  }}
                  onDragEnd={() => setDraggedIdx(null)}
                  onClick={() => setSelectedSectionId(sec.id)}
                  className={`p-3 rounded-md border cursor-pointer flex items-center justify-between gap-2 transition ${
                    selectedSectionId === sec.id
                      ? 'border-[#1875F0] bg-[#F4F8FF] dark:bg-blue-950/25'
                      : 'border-[#DCE3EC] dark:border-slate-800 hover:bg-[#F8FAFC] dark:hover:bg-slate-800/50'
                  } ${draggedIdx === idx ? 'opacity-50' : ''}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0 cursor-grab" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#1C2532] dark:text-slate-100 truncate">
                        {sec.title || sec.type}
                      </p>
                      <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400 font-mono-tabular">
                        {sec.type} · {sec.visible ? 'visible' : 'hidden'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      aria-label="Move up"
                      onClick={() => moveSection(idx, -1)}
                      className="p-1 text-[#5C6B7A] hover:text-[#1C2532] dark:text-slate-400 dark:hover:text-white"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Move down"
                      onClick={() => moveSection(idx, 1)}
                      className="p-1 text-[#5C6B7A] hover:text-[#1C2532] dark:text-slate-400 dark:hover:text-white"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Duplicate section"
                      onClick={() => duplicateSection(sec.id)}
                      className="p-1 text-[#5C6B7A] hover:text-[#1875F0] dark:text-slate-400 dark:hover:text-blue-400"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Toggle visibility"
                      onClick={() => toggleSectionVisibility(sec.id)}
                      className="p-1 text-[#5C6B7A] hover:text-[#1C2532] dark:text-slate-400 dark:hover:text-white"
                    >
                      {sec.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      aria-label="Remove section"
                      onClick={() => removeSection(sec.id)}
                      className="p-1 text-rose-500 hover:text-rose-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-lg border border-[#DCE3EC] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5C6B7A] dark:text-slate-400 mb-3">Add Page Section</p>
              <div className="flex flex-wrap gap-2">
                {SECTION_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.type}
                    type="button"
                    onClick={() => addSection(tpl)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md border border-[#CBD5E1] dark:border-slate-700 text-[#1C2532] dark:text-slate-200 hover:bg-[#F4F6F9] dark:hover:bg-slate-800"
                  >
                    <Plus className="w-3 h-3" /> {tpl.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Section Inspector */}
          <div className="lg:col-span-7">
            {selectedSection ? (
              <div className="rounded-lg border border-[#DCE3EC] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#DCE3EC] dark:border-slate-800 pb-3">
                  <div>
                    <p className="text-[11px] font-mono-tabular uppercase text-[#5C6B7A] dark:text-slate-400">Editing Section</p>
                    <h3 className="text-sm font-semibold text-[#1C2532] dark:text-slate-100">{selectedSection.type}</h3>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-[#5C6B7A] dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={selectedSection.visible}
                      onChange={(e) => updateSelectedSection({ visible: e.target.checked })}
                      className="accent-[#1875F0]"
                    />
                    Visible on Storefront
                  </label>
                </div>

                <div>
                  <label className="text-xs font-medium text-[#5C6B7A] dark:text-slate-400 block mb-1">Eyebrow / Badge Text</label>
                  <input
                    value={selectedSection.badgeText || ''}
                    onChange={(e) => updateSelectedSection({ badgeText: e.target.value })}
                    placeholder="e.g. New Season · Limited Edition"
                    className="w-full px-3 py-2 text-sm rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[#5C6B7A] dark:text-slate-400 block mb-1">Heading / Title</label>
                  <input
                    value={selectedSection.title}
                    onChange={(e) => updateSelectedSection({ title: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[#5C6B7A] dark:text-slate-400 block mb-1">Subtitle</label>
                  <input
                    value={selectedSection.subtitle}
                    onChange={(e) => updateSelectedSection({ subtitle: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-[#5C6B7A] dark:text-slate-400 block mb-1">Primary CTA Label</label>
                    <input
                      value={selectedSection.ctaLabel || ''}
                      onChange={(e) => updateSelectedSection({ ctaLabel: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#5C6B7A] dark:text-slate-400 block mb-1">Secondary CTA Label</label>
                    <input
                      value={selectedSection.secondaryCtaLabel || ''}
                      onChange={(e) => updateSelectedSection({ secondaryCtaLabel: e.target.value })}
                      placeholder="e.g. Learn More"
                      className="w-full px-3 py-2 text-sm rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-[#5C6B7A] dark:text-slate-400 block mb-1">
                    Section Image (Upload or URL)
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={selectedSection.imageUrl || ''}
                      onChange={(e) => updateSelectedSection({ imageUrl: e.target.value })}
                      placeholder="/src/assets/images/..."
                      className="flex-1 min-w-0 px-3 py-2 text-sm font-mono-tabular rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                    />
                    <label className="px-3 py-2 text-xs font-semibold bg-[#1875F0] hover:bg-[#1261C9] text-white rounded-md cursor-pointer whitespace-nowrap inline-flex items-center">
                      Upload
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="sr-only"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          try {
                            const res = await uploadStoreImage(store.id, file);
                            updateSelectedSection({ imageUrl: res.url });
                            pushToast('success', `Uploaded ${file.name} (${res.storage}).`);
                          } catch (err) {
                            pushToast('error', err instanceof Error ? err.message : 'Image upload failed.');
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-[#5C6B7A] dark:text-slate-400 block mb-1">Body Copy</label>
                  <textarea
                    rows={3}
                    value={selectedSection.body || ''}
                    onChange={(e) => updateSelectedSection({ body: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                  />
                </div>

                {/* Component Placement, Layout & Visual Overrides */}
                <div className="pt-3 border-t border-[#DCE3EC] dark:border-slate-800 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#5C6B7A] dark:text-slate-400">
                    Placement, Layout & Style Overrides
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[11px] text-[#5C6B7A] dark:text-slate-400 block mb-1">Text Alignment</label>
                      <select
                        value={selectedSection.alignment || 'left'}
                        onChange={(e) => updateSelectedSection({ alignment: e.target.value as PageSection['alignment'] })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                      >
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                        <option value="right">Right</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] text-[#5C6B7A] dark:text-slate-400 block mb-1">Image Placement</label>
                      <select
                        value={selectedSection.imagePosition || 'right'}
                        onChange={(e) => updateSelectedSection({ imagePosition: e.target.value as PageSection['imagePosition'] })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                      >
                        <option value="right">Image Right</option>
                        <option value="left">Image Left</option>
                        <option value="top">Image Top</option>
                        <option value="background">Full Background</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] text-[#5C6B7A] dark:text-slate-400 block mb-1">Layout Variant</label>
                      <select
                        value={selectedSection.layoutVariant || 'default'}
                        onChange={(e) => updateSelectedSection({ layoutVariant: e.target.value as PageSection['layoutVariant'] })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                      >
                        <option value="default">Default</option>
                        <option value="split">Split 50/50</option>
                        <option value="full-bleed">Full Bleed</option>
                        <option value="compact">Compact</option>
                        <option value="spacious">Spacious</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] text-[#5C6B7A] dark:text-slate-400 block mb-1">Grid Columns</label>
                      <select
                        value={selectedSection.columns || 3}
                        onChange={(e) => updateSelectedSection({ columns: Number(e.target.value) as 2 | 3 | 4 })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                      >
                        <option value={2}>2 Columns</option>
                        <option value={3}>3 Columns</option>
                        <option value={4}>4 Columns</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] text-[#5C6B7A] dark:text-slate-400 block mb-1">Vertical Padding</label>
                      <select
                        value={selectedSection.paddingY || 'md'}
                        onChange={(e) => updateSelectedSection({ paddingY: e.target.value as PageSection['paddingY'] })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                      >
                        <option value="none">None</option>
                        <option value="sm">Small</option>
                        <option value="md">Medium</option>
                        <option value="lg">Large</option>
                        <option value="xl">Extra Large</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] text-[#5C6B7A] dark:text-slate-400 block mb-1">
                        Overlay Opacity ({selectedSection.overlayOpacity ?? 40}%)
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={85}
                        step={5}
                        value={selectedSection.overlayOpacity ?? 40}
                        onChange={(e) => updateSelectedSection({ overlayOpacity: Number(e.target.value) })}
                        className="w-full accent-[#1875F0]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] text-[#5C6B7A] dark:text-slate-400 block mb-1">Section Background Override</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={selectedSection.backgroundColor || config.backgroundColor}
                          onChange={(e) => updateSelectedSection({ backgroundColor: e.target.value })}
                          className="w-8 h-8 rounded border border-[#CBD5E1] dark:border-slate-700 cursor-pointer bg-transparent"
                        />
                        <input
                          value={selectedSection.backgroundColor || ''}
                          onChange={(e) => updateSelectedSection({ backgroundColor: e.target.value || undefined })}
                          placeholder="Inherit theme"
                          className="flex-1 min-w-0 px-2 py-1 text-xs font-mono-tabular rounded border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="text-[11px] text-[#5C6B7A] dark:text-slate-400 block mb-1">Section Text Color Override</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={selectedSection.textColor || config.textColor}
                          onChange={(e) => updateSelectedSection({ textColor: e.target.value })}
                          className="w-8 h-8 rounded border border-[#CBD5E1] dark:border-slate-700 cursor-pointer bg-transparent"
                        />
                        <input
                          value={selectedSection.textColor || ''}
                          onChange={(e) => updateSelectedSection({ textColor: e.target.value || undefined })}
                          placeholder="Inherit theme"
                          className="flex-1 min-w-0 px-2 py-1 text-xs font-mono-tabular rounded border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-[#DCE3EC] dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-[#5C6B7A] dark:text-slate-400">
                Select a section from the stack to customize its copy, imagery, and call to action.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: DESIGN TOKENS, TYPOGRAPHY, HEADER & FOOTER */}
      {activeTab === 'tokens' && (
        <div className="rounded-lg border border-[#DCE3EC] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-[#1C2532] dark:text-slate-100">Colors, Typography & Card Geometry</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs text-[#5C6B7A] dark:text-slate-400 block mb-1">Primary Color</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={config.primaryColor}
                    onChange={(e) => setConfig({ ...config, primaryColor: e.target.value })}
                    className="w-8 h-8 rounded border border-[#CBD5E1] dark:border-slate-700 cursor-pointer bg-transparent"
                  />
                  <input
                    value={config.primaryColor}
                    onChange={(e) => setConfig({ ...config, primaryColor: e.target.value })}
                    className="flex-1 min-w-0 px-2 py-1 text-xs font-mono-tabular rounded border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs text-[#5C6B7A] dark:text-slate-400 block mb-1">Accent Color</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={config.accentColor}
                    onChange={(e) => setConfig({ ...config, accentColor: e.target.value })}
                    className="w-8 h-8 rounded border border-[#CBD5E1] dark:border-slate-700 cursor-pointer bg-transparent"
                  />
                  <input
                    value={config.accentColor}
                    onChange={(e) => setConfig({ ...config, accentColor: e.target.value })}
                    className="flex-1 min-w-0 px-2 py-1 text-xs font-mono-tabular rounded border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs text-[#5C6B7A] dark:text-slate-400 block mb-1">Background</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={config.backgroundColor}
                    onChange={(e) => setConfig({ ...config, backgroundColor: e.target.value })}
                    className="w-8 h-8 rounded border border-[#CBD5E1] dark:border-slate-700 cursor-pointer bg-transparent"
                  />
                  <input
                    value={config.backgroundColor}
                    onChange={(e) => setConfig({ ...config, backgroundColor: e.target.value })}
                    className="flex-1 min-w-0 px-2 py-1 text-xs font-mono-tabular rounded border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs text-[#5C6B7A] dark:text-slate-400 block mb-1">Surface Color</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={config.surfaceColor}
                    onChange={(e) => setConfig({ ...config, surfaceColor: e.target.value })}
                    className="w-8 h-8 rounded border border-[#CBD5E1] dark:border-slate-700 cursor-pointer bg-transparent"
                  />
                  <input
                    value={config.surfaceColor}
                    onChange={(e) => setConfig({ ...config, surfaceColor: e.target.value })}
                    className="flex-1 min-w-0 px-2 py-1 text-xs font-mono-tabular rounded border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs text-[#5C6B7A] dark:text-slate-400 block mb-1">Text Color</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={config.textColor}
                    onChange={(e) => setConfig({ ...config, textColor: e.target.value })}
                    className="w-8 h-8 rounded border border-[#CBD5E1] dark:border-slate-700 cursor-pointer bg-transparent"
                  />
                  <input
                    value={config.textColor}
                    onChange={(e) => setConfig({ ...config, textColor: e.target.value })}
                    className="flex-1 min-w-0 px-2 py-1 text-xs font-mono-tabular rounded border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs text-[#5C6B7A] dark:text-slate-400 block mb-1">Heading Font</label>
                <select
                  value={config.headingFont || 'display'}
                  onChange={(e) => setConfig({ ...config, headingFont: e.target.value as ThemeConfig['headingFont'] })}
                  className="w-full px-2.5 py-1.5 text-xs rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                >
                  <option value="display">Editorial Display</option>
                  <option value="sans">Modern Sans</option>
                  <option value="serif">Classic Serif</option>
                  <option value="mono">Technical Mono</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-[#5C6B7A] dark:text-slate-400 block mb-1">Body Font</label>
                <select
                  value={config.bodyFont || 'sans'}
                  onChange={(e) => setConfig({ ...config, bodyFont: e.target.value as ThemeConfig['bodyFont'] })}
                  className="w-full px-2.5 py-1.5 text-xs rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                >
                  <option value="sans">Clean Sans</option>
                  <option value="serif">Editorial Serif</option>
                  <option value="mono">Mono</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-[#5C6B7A] dark:text-slate-400 block mb-1">Product Card Style</label>
                <select
                  value={config.cardStyle}
                  onChange={(e) => setConfig({ ...config, cardStyle: e.target.value as ThemeConfig['cardStyle'] })}
                  className="w-full px-2.5 py-1.5 text-xs rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                >
                  <option value="gallery">Gallery</option>
                  <option value="bordered">Bordered</option>
                  <option value="editorial">Editorial</option>
                  <option value="technical">Technical</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-[#5C6B7A] dark:text-slate-400 block mb-1">Container Width</label>
                <select
                  value={config.containerWidth || 'standard'}
                  onChange={(e) => setConfig({ ...config, containerWidth: e.target.value as ThemeConfig['containerWidth'] })}
                  className="w-full px-2.5 py-1.5 text-xs rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                >
                  <option value="narrow">Narrow (1024px)</option>
                  <option value="standard">Standard (1280px)</option>
                  <option value="wide">Wide (1440px)</option>
                  <option value="full">Full Bleed (100%)</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-[#5C6B7A] dark:text-slate-400 block mb-1">Default Grid Columns</label>
                <select
                  value={config.gridColumns || 3}
                  onChange={(e) => setConfig({ ...config, gridColumns: Number(e.target.value) as 2 | 3 | 4 })}
                  className="w-full px-2.5 py-1.5 text-xs rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                >
                  <option value={2}>2 Columns</option>
                  <option value={3}>3 Columns</option>
                  <option value={4}>4 Columns</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-[#5C6B7A] dark:text-slate-400 block mb-1">Hero Layout Override</label>
                <select
                  value={config.heroLayoutOverride || ''}
                  onChange={(e) => setConfig({ ...config, heroLayoutOverride: e.target.value || undefined })}
                  className="w-full px-2.5 py-1.5 text-xs rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                >
                  <option value="">Theme Default</option>
                  {THEME_HERO_LAYOUTS.map((hl) => (
                    <option key={hl} value={hl}>
                      {hl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-[#5C6B7A] dark:text-slate-400 block mb-1">Button Radius</label>
                <div className="flex gap-1.5">
                  {(['none', 'sm', 'md', 'full'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setConfig({ ...config, buttonRadius: r })}
                      className={`px-3 py-1.5 text-xs font-medium border rounded-md transition ${
                        config.buttonRadius === r
                          ? 'bg-[#1875F0] text-white border-[#1875F0]'
                          : 'border-[#CBD5E1] dark:border-slate-700 text-[#5C6B7A] dark:text-slate-300 hover:border-[#1875F0]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs text-[#5C6B7A] dark:text-slate-400 block mb-1">Header Layout Style</label>
                <div className="flex gap-1.5">
                  {(['centered', 'split', 'compact'] as const).map((hs) => (
                    <button
                      key={hs}
                      type="button"
                      onClick={() => setConfig({ ...config, headerStyle: hs })}
                      className={`px-3 py-1.5 text-xs font-medium border rounded-md capitalize transition ${
                        config.headerStyle === hs
                          ? 'bg-[#1875F0] text-white border-[#1875F0]'
                          : 'border-[#CBD5E1] dark:border-slate-700 text-[#5C6B7A] dark:text-slate-300 hover:border-[#1875F0]'
                      }`}
                    >
                      {hs}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-[#1C2532] dark:text-slate-100">Header Logo, Navigation, Announcement & Footer</h3>
            <div>
              <label className="text-xs text-[#5C6B7A] dark:text-slate-400 block mb-1">Store Logo Image (Optional)</label>
              <div className="flex gap-2">
                <input
                  value={config.logoImageUrl || ''}
                  onChange={(e) => setConfig({ ...config, logoImageUrl: e.target.value })}
                  placeholder="https://... or upload logo"
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono-tabular rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                />
                <label className="px-3 py-1.5 text-xs font-semibold bg-[#1875F0] hover:bg-[#1261C9] text-white rounded-md cursor-pointer whitespace-nowrap inline-flex items-center">
                  Upload Logo
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="sr-only"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const res = await uploadStoreImage(store.id, file);
                        setConfig({ ...config, logoImageUrl: res.url });
                        pushToast('success', `Uploaded logo ${file.name}.`);
                      } catch (err) {
                        pushToast('error', err instanceof Error ? err.message : 'Logo upload failed.');
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs text-[#1C2532] dark:text-slate-300">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={config.headerSticky !== false}
                  onChange={(e) => setConfig({ ...config, headerSticky: e.target.checked })}
                  className="accent-[#1875F0]"
                />
                Sticky Header
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={config.headerShowSearch !== false}
                  onChange={(e) => setConfig({ ...config, headerShowSearch: e.target.checked })}
                  className="accent-[#1875F0]"
                />
                Show Search Bar
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={config.headerShowCurrency !== false}
                  onChange={(e) => setConfig({ ...config, headerShowCurrency: e.target.checked })}
                  className="accent-[#1875F0]"
                />
                Show Currency Picker
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={config.headerShowLocale !== false}
                  onChange={(e) => setConfig({ ...config, headerShowLocale: e.target.checked })}
                  className="accent-[#1875F0]"
                />
                Show Language Picker
              </label>
            </div>

            <div className="pt-2 border-t border-[#DCE3EC] dark:border-slate-800 space-y-2">
              <label className="inline-flex items-center gap-2 text-xs text-[#1C2532] dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={config.showAnnouncement}
                  onChange={(e) => setConfig({ ...config, showAnnouncement: e.target.checked })}
                  className="accent-[#1875F0]"
                />
                Display top announcement banner
              </label>
              <input
                value={config.announcementText}
                onChange={(e) => setConfig({ ...config, announcementText: e.target.value })}
                placeholder="Complimentary shipping on orders over $200"
                className="w-full px-3 py-2 text-sm rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
              />
            </div>

            <div className="pt-2 border-t border-[#DCE3EC] dark:border-slate-800 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-[#5C6B7A] dark:text-slate-400 block mb-1">Footer Layout</label>
                  <select
                    value={config.footerStyle || 'columns'}
                    onChange={(e) => setConfig({ ...config, footerStyle: e.target.value as ThemeConfig['footerStyle'] })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                  >
                    <option value="columns">Multi-Column</option>
                    <option value="editorial">Editorial</option>
                    <option value="minimal">Minimal</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-[#5C6B7A] dark:text-slate-400 block mb-1">Footer Tagline / Copyright</label>
                  <input
                    value={config.footerText || ''}
                    onChange={(e) => setConfig({ ...config, footerText: e.target.value })}
                    placeholder={`© ${new Date().getFullYear()} ${store.name}`}
                    className="w-full px-2.5 py-1.5 text-xs rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100"
                  />
                </div>
              </div>
              <p className="text-xs text-[#5C6B7A] dark:text-slate-400 font-mono-tabular">
                Last published: {new Date(config.publishedAt).toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* LIVE RESPONSIVE PREVIEW STAGE */}
      {showPreview && !previewFullscreen && (
        <div className="rounded-lg border border-[#DCE3EC] dark:border-slate-800 bg-[#F4F6F9] dark:bg-slate-950 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C6B7A] dark:text-slate-400 mb-3">
            <span>
              Live Interactive Storefront Preview · <strong className="text-[#1C2532] dark:text-slate-200">{config.themeId}</strong> · UI Kit:{' '}
              <strong className="text-[#1875F0]">{UI_LIBRARY_MAP[config.uiLibrary ?? 'native'].name}</strong> ({viewport})
            </span>
            <div className="flex items-center gap-3">
              <span>Edits reflect immediately before publishing</span>
              <button
                type="button"
                onClick={() => setPreviewFullscreen(true)}
                title="Expand Live Preview to Full Screen"
                aria-label="Expand Live Preview to Full Screen"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#1C2532] dark:text-slate-200 hover:bg-[#E2E8F0] dark:hover:bg-slate-800 font-semibold transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5" /> Full Screen
              </button>
            </div>
          </div>
          <div
            className={`mx-auto border border-[#CBD5E1] dark:border-slate-800 rounded-lg overflow-hidden shadow-lg bg-white transition-all duration-300 ${
              viewport === 'mobile' ? 'max-w-[390px]' : viewport === 'tablet' ? 'max-w-[768px]' : 'w-full'
            }`}
          >
            <div className="max-h-[680px] overflow-y-auto">
              <StorefrontEngine slug={store.slug} embeddedPreview overrideThemeConfig={config} />
            </div>
          </div>
        </div>
      )}

      {/* FULL-SCREEN LIVE PREVIEW WITH TOP THEME SWITCHER BAR & EXIT BUTTON */}
      {showPreview && previewFullscreen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#0F172A]">
          <div className="bg-[#1F2A37] text-slate-200 border-b border-slate-700 px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-white">
                Live Preview: {store.name}
              </span>
              <div className="inline-flex rounded-md border border-slate-600 bg-[#263343] p-0.5">
                {(
                  [
                    ['desktop', Monitor, 'Desktop'],
                    ['tablet', Tablet, 'Tablet'],
                    ['mobile', Smartphone, 'Mobile'],
                  ] as const
                ).map(([vp, Icon, label]) => (
                  <button
                    key={vp}
                    type="button"
                    onClick={() => setViewport(vp)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs transition ${
                      viewport === vp ? 'bg-[#1875F0] text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" /> {label}
                  </button>
                ))}
              </div>
              <label htmlFor="fs-theme-select" className="text-slate-400">
                Theme:
              </label>
              <select
                id="fs-theme-select"
                value={config.themeId}
                onChange={(e) => handleSwitchTheme(e.target.value as ThemeId)}
                className="bg-[#263343] border border-slate-600 rounded px-2 py-1 text-xs text-white"
              >
                {ALL_THEMES_ALPHABETICAL.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <label htmlFor="fs-uilib-select" className="text-slate-400">
                UI Kit:
              </label>
              <select
                id="fs-uilib-select"
                value={config.uiLibrary ?? 'native'}
                onChange={(e) => handleSelectUiLibrary(e.target.value as UiLibraryId)}
                className="bg-[#263343] border border-slate-600 rounded px-2 py-1 text-xs text-white"
              >
                {UI_LIBRARIES.map((lib) => (
                  <option key={lib.id} value={lib.id}>
                    {lib.name} ({lib.version})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveTheme()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1875F0] hover:bg-[#1261C9] text-white font-semibold disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" /> {saving ? 'Publishing…' : 'Publish Changes'}
              </button>
              <button
                type="button"
                onClick={() => setPreviewFullscreen(false)}
                aria-label="Exit Full Screen"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-500 bg-slate-800 hover:bg-slate-700 text-white font-semibold"
              >
                <Minimize2 className="w-3.5 h-3.5" /> Exit Full Screen
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto bg-[#0F172A] p-4">
            <div
              className={`mx-auto border border-slate-700 rounded-lg overflow-hidden shadow-2xl bg-white transition-all duration-300 ${
                viewport === 'mobile' ? 'max-w-[390px]' : viewport === 'tablet' ? 'max-w-[768px]' : 'w-full'
              }`}
            >
              <StorefrontEngine slug={store.slug} embeddedPreview overrideThemeConfig={config} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

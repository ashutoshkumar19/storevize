import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Menu,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { APP_IDENTITY } from '../../../shared/constants';
import { StoreVizeLogo } from '../components/ui/Primitives';
import {
  DOC_CATEGORIES,
  DOC_CHAPTERS,
  type DocChapter,
  type DocCodeBlock,
  type DocQuickAction,
  getAdjacentChapters,
  getChapterById,
  searchDocs,
} from '../data/docs';
import { apiRequest, getStorefrontLaunchUrl } from '../lib/api';
import { type AdminSection, type SessionUser, useAppStore } from '../store/useAppStore';
import type { CurrencyRate, Store } from '../../../shared/types';

const DEPLOYMENT_TABS = [
  { id: 'local-setup', label: 'Local & Docker' },
  { id: 'cloud-aws', label: 'AWS' },
  { id: 'cloud-gcp', label: 'Google Cloud (GCS)' },
  { id: 'cloud-azure', label: 'Microsoft Azure' },
];

function CodeBlock({ block }: { block: DocCodeBlock }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(block.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rounded-lg border border-slate-800 bg-[#151D27] text-slate-200 overflow-hidden my-4">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-800 bg-[#111821] text-xs">
        <div className="flex items-center gap-2 text-slate-300 truncate">
          <span className="font-medium truncate">{block.title}</span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="text-slate-400 font-mono">{block.language}</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Copy ${block.title}`}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-[13px] leading-relaxed font-mono text-slate-200">
        <code>{block.code}</code>
      </pre>
    </div>
  );
}

export function DocsPage({
  initialChapterId,
  returnToAdminSection,
}: {
  initialChapterId?: string;
  returnToAdminSection?: AdminSection;
}) {
  const { user, setView, setSession, pushToast, darkMode, toggleDarkMode } = useAppStore();
  const [activeChapterId, setActiveChapterId] = useState<string>(() => getChapterById(initialChapterId).id);
  const [activeSubsectionId, setActiveSubsectionId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [launchingAction, setLaunchingAction] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const chapter: DocChapter = useMemo(() => getChapterById(activeChapterId), [activeChapterId]);
  const { prev, next } = useMemo(() => getAdjacentChapters(chapter.id), [chapter.id]);
  const searchHits = useMemo(() => searchDocs(searchQuery), [searchQuery]);
  const activeCategory = useMemo(
    () => DOC_CATEGORIES.find((c) => c.id === chapter.categoryId) ?? DOC_CATEGORIES[0],
    [chapter.categoryId],
  );

  // Sync URL path (/docs/<chapterId>) without full page reload
  useEffect(() => {
    try {
      const target = `/docs/${encodeURIComponent(chapter.id)}`;
      if (window.location.pathname !== target || window.location.search) {
        window.history.replaceState({}, '', target);
      }
    } catch {
      // ignore sandbox history errors
    }
    setActiveSubsectionId(chapter.subsections[0]?.id ?? '');
  }, [chapter.id, chapter.subsections]);

  // Keyboard shortcut: "/" focuses docs search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setSearchFocused(false);
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const selectChapter = (chapterId: string, subsectionId?: string) => {
    setActiveChapterId(chapterId);
    try {
      const target = `/docs/${encodeURIComponent(chapterId)}`;
      if (window.location.pathname !== target) {
        window.history.pushState({}, '', target);
      }
    } catch {
      // ignore
    }
    setMobileNavOpen(false);
    setSearchFocused(false);
    setSearchQuery('');
    if (subsectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(subsectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          setActiveSubsectionId(subsectionId);
        }
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const scrollToSubsection = (subsectionId: string) => {
    setActiveSubsectionId(subsectionId);
    const el = document.getElementById(subsectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleCopyChapterLink = async () => {
    const shareUrl = `${window.location.origin}/docs/${encodeURIComponent(chapter.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setLinkCopied(true);
      pushToast('success', 'Direct documentation link copied to clipboard.');
      window.setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      pushToast('info', `Share link: /docs/${chapter.id}`);
    }
  };

  const handleReturnToApp = () => {
    if (user && returnToAdminSection) {
      setView({ name: 'admin', section: returnToAdminSection });
    } else if (user) {
      setView({ name: 'admin', section: 'overview' });
    } else {
      setView({ name: 'landing' });
    }
  };

  const handleQuickAction = async (action: DocQuickAction) => {
    const target = action.target;
    if (target.type === 'openapi') return;
    if (target.type === 'storefront') {
      window.open(getStorefrontLaunchUrl(target.slug), '_blank', 'noopener');
      return;
    }
    if (user) {
      setView(target.type === 'platform' ? { name: 'platform' } : { name: 'admin', section: target.section });
      return;
    }
    setLaunchingAction(true);
    try {
      const res = await apiRequest<{ token: string; user: SessionUser; stores: Store[]; currencies?: CurrencyRate[] }>(
        '/auth/demo',
        { method: 'POST', body: JSON.stringify({ tenant: 'alder' }) },
      );
      setSession(res.token, res.user, res.stores, res.currencies);
      setView(target.type === 'platform' ? { name: 'platform' } : { name: 'admin', section: target.section });
      pushToast('success', `Signed in as ${res.user.name} (${res.stores.length} stores)`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Sign in to access the merchant panel.');
      setView({ name: 'auth', mode: 'login' });
    } finally {
      setLaunchingAction(false);
    }
  };

  const renderSidebarNav = () => (
    <nav aria-label="Documentation chapters" className="space-y-6 pb-8">
      {DOC_CATEGORIES.map((category) => {
        const chaptersInCategory = DOC_CHAPTERS.filter((c) => c.categoryId === category.id);
        return (
          <div key={category.id} className="space-y-1">
            <p className="px-3 pb-1 text-xs font-semibold text-[#5C6B7A] dark:text-slate-400">
              {category.label}
            </p>
            {chaptersInCategory.map((item) => {
              const isActive = item.id === chapter.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => selectChapter(item.id)}
                  className={`w-full text-left flex items-baseline gap-2.5 px-3 py-2 rounded-md text-[13px] transition-colors ${
                    isActive
                      ? 'bg-[#EBF4FF] dark:bg-[#1875F0]/20 text-[#1261C9] dark:text-[#60A5FA] font-semibold'
                      : 'text-[#3B4859] dark:text-slate-300 hover:bg-[#F4F6F9] dark:hover:bg-slate-800/70 hover:text-[#1C2532] dark:hover:text-white'
                  }`}
                >
                  <span className="font-mono text-[11px] tabular-nums text-[#7C8B9E] dark:text-slate-500 shrink-0">
                    {item.chapterNumber}
                  </span>
                  <span className="leading-snug">{item.title}</span>
                </button>
              );
            })}
          </div>
        );
      })}
    </nav>
  );

  const isDeploymentChapter = DEPLOYMENT_TABS.some((t) => t.id === chapter.id);

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100 flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 border-b border-[#DCE3EC] dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm">
        <div className="max-w-[1440px] mx-auto h-full flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand & Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open documentation chapters"
              className="lg:hidden p-1.5 rounded-md text-[#3B4859] dark:text-slate-300 hover:bg-[#F4F6F9] dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleReturnToApp}
              aria-label="Return to StoreVize"
              className="whitespace-nowrap shrink-0"
            >
              <StoreVizeLogo />
            </button>
            <span aria-hidden="true" className="hidden sm:inline text-[#CBD5E1] dark:text-slate-700">
              /
            </span>
            <span className="hidden sm:inline text-sm font-semibold text-[#5C6B7A] dark:text-slate-300 whitespace-nowrap shrink-0">
              Documentation
            </span>
          </div>

          {/* Zone 2: Live Documentation Search (Desktop/Tablet) */}
          <div className="hidden md:block relative flex-1 max-w-md">
            <div className="relative flex items-center">
              <Search
                className="w-4 h-4 text-[#7C8B9E] dark:text-slate-400 absolute left-3 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search setup, AWS, GCP, PhonePe, connectors…"
                aria-label="Search documentation"
                className="w-full h-9 pl-9 pr-10 text-sm rounded-md bg-[#F4F6F9] dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-700 text-[#1C2532] dark:text-slate-100 placeholder:text-[#7C8B9E] dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#1875F0] focus:bg-white dark:focus:bg-slate-900 transition-colors"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 p-0.5 text-[#7C8B9E] hover:text-[#1C2532] dark:hover:text-white"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-block absolute right-2.5 text-[11px] font-mono text-[#7C8B9E] dark:text-slate-500 px-1.5 py-0.5 border border-[#DCE3EC] dark:border-slate-700 rounded">
                  /
                </kbd>
              )}
            </div>

            {searchFocused && searchQuery.trim().length > 0 && (
              <div
                role="listbox"
                aria-label="Search results"
                className="absolute left-0 right-0 mt-1.5 max-h-96 overflow-y-auto rounded-lg bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-700 shadow-lg z-50 divide-y divide-[#EEF2F7] dark:divide-slate-800"
              >
                {searchHits.length === 0 ? (
                  <div className="p-4 text-sm text-[#5C6B7A] dark:text-slate-400">
                    No chapters matched “{searchQuery}”. Try searching for “AWS”, “GCS”, “PhonePe”, “Shiprocket”, or “themes”.
                  </div>
                ) : (
                  searchHits.slice(0, 8).map((hit) => (
                    <div key={hit.chapter.id} className="p-3 hover:bg-[#F8FAFC] dark:hover:bg-slate-800/70">
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          selectChapter(hit.chapter.id);
                        }}
                        className="w-full text-left"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[#1C2532] dark:text-white">
                            {hit.chapter.chapterNumber}. {hit.chapter.title}
                          </span>
                          <span className="text-xs text-[#7C8B9E] dark:text-slate-400 tabular-nums shrink-0">
                            {hit.chapter.readMinutes} min
                          </span>
                        </div>
                        <p className="text-xs text-[#5C6B7A] dark:text-slate-400 mt-0.5 line-clamp-1">
                          {hit.chapter.summary}
                        </p>
                      </button>
                      {hit.matchedSubsections.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                          {hit.matchedSubsections.slice(0, 3).map((sub) => (
                            <button
                              key={sub.id}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                selectChapter(hit.chapter.id, sub.id);
                              }}
                              className="text-xs font-medium text-[#1875F0] dark:text-[#60A5FA] hover:underline"
                            >
                              {sub.title}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Zone 3: Theme Toggle + Primary Return Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-md border border-[#DCE3EC] dark:border-slate-700 text-[#5C6B7A] dark:text-slate-300 hover:bg-[#F4F6F9] dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            </button>
            <button
              type="button"
              onClick={handleReturnToApp}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1875F0] hover:bg-[#1261C9] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{user ? 'Control Panel' : 'Back to App'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div role="dialog" aria-modal="true" aria-label="Documentation chapters" className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-80 max-w-[85vw] h-full bg-white dark:bg-slate-950 border-r border-[#DCE3EC] dark:border-slate-800 flex flex-col shadow-2xl">
            <div className="h-14 px-4 border-b border-[#DCE3EC] dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-sm">
                <BookOpen className="w-4 h-4 text-[#1875F0]" aria-hidden="true" />
                <span>StoreVize Guides</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close chapters menu"
                className="p-1.5 rounded text-[#5C6B7A] hover:text-[#1C2532] dark:text-slate-400 dark:hover:text-white"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">{renderSidebarNav()}</div>
          </div>
          <button
            type="button"
            aria-label="Close menu backdrop"
            className="flex-1 bg-black/40"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* 3-Column Enterprise Documentation Shell */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto flex">
        {/* Left Sticky Sidebar */}
        <aside
          aria-label="Documentation sidebar"
          className="hidden lg:block w-72 shrink-0 border-r border-[#E5EAF0] dark:border-slate-800 px-4 py-6 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto"
        >
          {renderSidebarNav()}
        </aside>

        {/* Main Editorial Reading Column */}
        <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 px-5 sm:px-10 lg:px-14 py-6 sm:py-8 lg:py-10 max-w-4xl focus:outline-none">
          {/* Mobile Full-Width Search */}
          <div className="md:hidden relative mb-6">
            <div className="relative flex items-center">
              <Search
                className="w-4 h-4 text-[#7C8B9E] dark:text-slate-400 absolute left-3 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search AWS, GCP, Azure, PhonePe, themes…"
                aria-label="Search documentation on mobile"
                className="w-full h-10 pl-9 pr-9 text-sm rounded-md bg-[#F4F6F9] dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-700 text-[#1C2532] dark:text-slate-100 placeholder:text-[#7C8B9E] focus:outline-none focus:ring-2 focus:ring-[#1875F0]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear mobile search"
                  className="absolute right-2.5 p-1 text-[#7C8B9E]"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
            {searchFocused && searchQuery.trim().length > 0 && (
              <div
                role="listbox"
                aria-label="Mobile search results"
                className="mt-1.5 max-h-72 overflow-y-auto rounded-lg bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-700 shadow-lg divide-y divide-[#EEF2F7] dark:divide-slate-800"
              >
                {searchHits.length === 0 ? (
                  <div className="p-3 text-xs text-[#5C6B7A] dark:text-slate-400">
                    No chapters matched “{searchQuery}”.
                  </div>
                ) : (
                  searchHits.slice(0, 6).map((hit) => (
                    <button
                      key={hit.chapter.id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        selectChapter(hit.chapter.id);
                      }}
                      className="w-full text-left p-3 hover:bg-[#F8FAFC] dark:hover:bg-slate-800"
                    >
                      <p className="text-sm font-semibold text-[#1C2532] dark:text-white">
                        {hit.chapter.chapterNumber}. {hit.chapter.title}
                      </p>
                      <p className="text-xs text-[#5C6B7A] dark:text-slate-400 mt-0.5 line-clamp-1">
                        {hit.chapter.summary}
                      </p>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Interactive Deployment Environment Tabs when viewing Local/Cloud setup */}
          {isDeploymentChapter && (
            <div className="mb-8">
              <p className="text-xs font-medium text-[#5C6B7A] dark:text-slate-400 mb-2">
                Select deployment environment
              </p>
              <div
                role="tablist"
                aria-label="Deployment targets"
                className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F4F6F9] dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-lg"
              >
                {DEPLOYMENT_TABS.map((tab) => {
                  const active = tab.id === chapter.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => selectChapter(tab.id)}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-white dark:bg-slate-800 text-[#1875F0] dark:text-[#60A5FA] shadow-sm'
                          : 'text-[#5C6B7A] dark:text-slate-400 hover:text-[#1C2532] dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Chapter Header */}
          <div className="pb-8 border-b border-[#E5EAF0] dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C6B7A] dark:text-slate-400">
              <span>{activeCategory.label}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Chapter {chapter.chapterNumber} of {DOC_CHAPTERS.length}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{chapter.readMinutes} min read</span>
              <span aria-hidden="true">·</span>
              <span>{chapter.audience}</span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1C2532] dark:text-white mt-3 leading-tight text-balance">
              {chapter.chapterNumber}. {chapter.title}
            </h1>

            <p className="text-base text-[#4A5568] dark:text-slate-300 mt-4 leading-relaxed max-w-3xl">
              {chapter.summary}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              {chapter.quickAction &&
                (chapter.quickAction.target.type === 'openapi' ? (
                  <a
                    href={`${APP_IDENTITY.API_BASE_PATH}/platform/openapi`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1875F0] hover:bg-[#1261C9] rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>{chapter.quickAction.label}</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={launchingAction}
                    onClick={() => void handleQuickAction(chapter.quickAction!)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1875F0] hover:bg-[#1261C9] rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    <span>{launchingAction ? 'Opening…' : chapter.quickAction.label}</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                ))}
              <button
                type="button"
                onClick={() => void handleCopyChapterLink()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#3B4859] dark:text-slate-200 border border-[#DCE3EC] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                {linkCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" /> : <Link2 className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{linkCopied ? 'Link Copied' : 'Copy Chapter Link'}</span>
              </button>
            </div>
          </div>

          {/* Subsections */}
          <div className="divide-y divide-[#E5EAF0] dark:divide-slate-800">
            {chapter.subsections.map((sub) => (
              <section key={sub.id} id={sub.id} className="py-8 scroll-mt-20 space-y-4">
                <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#1C2532] dark:text-white">
                  {sub.title}
                </h2>

                {sub.paragraphs.map((p, idx) => (
                  <p key={idx} className="text-[15px] leading-7 text-[#3B4859] dark:text-slate-300">
                    {p}
                  </p>
                ))}

                {sub.bullets && sub.bullets.length > 0 && (
                  <ul className="space-y-2.5 pl-5 list-disc marker:text-[#1875F0] text-[15px] leading-relaxed text-[#3B4859] dark:text-slate-300">
                    {sub.bullets.map((b, idx) => (
                      <li key={idx}>{b}</li>
                    ))}
                  </ul>
                )}

                {sub.steps && sub.steps.length > 0 && (
                  <ol className="space-y-5 pt-2">
                    {sub.steps.map((step, idx) => (
                      <li key={idx} className="flex gap-4">
                        <span className="w-7 h-7 rounded-md bg-[#EBF4FF] dark:bg-[#1875F0]/20 text-[#1261C9] dark:text-[#60A5FA] font-mono text-xs font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <h3 className="text-sm font-bold text-[#1C2532] dark:text-white">{step.title}</h3>
                          <p className="text-sm leading-relaxed text-[#4A5568] dark:text-slate-300 mt-1">
                            {step.detail}
                          </p>
                          {step.code && <CodeBlock block={step.code} />}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}

                {sub.codeBlocks &&
                  sub.codeBlocks.map((block, idx) => <CodeBlock key={idx} block={block} />)}

                {sub.table && (
                  <div className="my-4 overflow-x-auto rounded-lg border border-[#DCE3EC] dark:border-slate-800">
                    <table className="w-full text-left border-collapse text-sm">
                      {sub.table.caption && (
                        <caption className="px-4 py-2.5 text-left text-xs font-semibold text-[#5C6B7A] dark:text-slate-400 bg-[#F8FAFC] dark:bg-slate-900 border-b border-[#DCE3EC] dark:border-slate-800">
                          {sub.table.caption}
                        </caption>
                      )}
                      <thead>
                        <tr className="bg-[#F8FAFC] dark:bg-slate-900/80 border-b border-[#DCE3EC] dark:border-slate-800 text-xs font-semibold text-[#3B4859] dark:text-slate-300">
                          {sub.table.headers.map((h) => (
                            <th key={h} className="px-4 py-2.5 whitespace-nowrap">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF2F7] dark:divide-slate-800/80">
                        {sub.table.rows.map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className="hover:bg-[#F8FAFC] dark:hover:bg-slate-900/50 transition-colors"
                          >
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className={`px-4 py-2.5 align-top leading-relaxed ${
                                  cIdx === 0
                                    ? 'font-mono text-xs font-semibold text-[#1C2532] dark:text-slate-100 whitespace-nowrap'
                                    : 'text-[13px] text-[#4A5568] dark:text-slate-300'
                                }`}
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {sub.example && (
                  <div className="my-5 rounded-lg border border-[#DCE3EC] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900/70 p-5 sm:p-6 space-y-3">
                    <p className="text-xs font-semibold text-[#1875F0] dark:text-[#60A5FA]">Worked Example</p>
                    <h3 className="font-display text-base font-bold text-[#1C2532] dark:text-white">
                      {sub.example.title}
                    </h3>
                    <p className="text-sm text-[#4A5568] dark:text-slate-300 leading-relaxed">
                      {sub.example.scenario}
                    </p>
                    <ol className="space-y-2 pt-1 pl-5 list-decimal text-sm text-[#3B4859] dark:text-slate-200 leading-relaxed">
                      {sub.example.walkthrough.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ol>
                    <div className="pt-3 border-t border-[#E5EAF0] dark:border-slate-800 text-sm text-[#1C2532] dark:text-white">
                      <span className="font-semibold">Outcome: </span>
                      <span className="text-[#3B4859] dark:text-slate-300">{sub.example.outcome}</span>
                    </div>
                    {sub.example.payload && <CodeBlock block={sub.example.payload} />}
                  </div>
                )}

                {sub.callout && (
                  <div
                    className={`my-4 rounded-lg border p-4 text-sm leading-relaxed ${
                      sub.callout.tone === 'security'
                        ? 'bg-[#FEF9EC] dark:bg-amber-950/30 border-[#F3D89A] dark:border-amber-800/70 text-[#5A3E05] dark:text-amber-200'
                        : sub.callout.tone === 'warning'
                          ? 'bg-[#FEF2F2] dark:bg-red-950/30 border-[#FECACA] dark:border-red-900/70 text-[#7F1D1D] dark:text-red-200'
                          : 'bg-[#F0F7FF] dark:bg-[#1875F0]/10 border-[#C6DDFB] dark:border-[#1875F0]/30 text-[#1D3E73] dark:text-blue-200'
                    }`}
                  >
                    <p className="font-semibold">{sub.callout.title}</p>
                    <p className="mt-1 opacity-90">{sub.callout.body}</p>
                  </div>
                )}
              </section>
            ))}
          </div>

          {/* Previous / Next Chapter Traversal */}
          <nav
            aria-label="Chapter pagination"
            className="mt-6 pt-6 border-t border-[#E5EAF0] dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            {prev ? (
              <button
                type="button"
                onClick={() => selectChapter(prev.id)}
                className="text-left p-4 rounded-lg border border-[#DCE3EC] dark:border-slate-800 hover:border-[#1875F0] dark:hover:border-[#60A5FA] transition-colors group"
              >
                <div className="flex items-center gap-1.5 text-xs text-[#5C6B7A] dark:text-slate-400">
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Previous Chapter</span>
                </div>
                <p className="text-sm font-semibold text-[#1C2532] dark:text-white group-hover:text-[#1875F0] dark:group-hover:text-[#60A5FA] mt-1">
                  {prev.chapterNumber}. {prev.title}
                </p>
              </button>
            ) : (
              <div />
            )}

            {next ? (
              <button
                type="button"
                onClick={() => selectChapter(next.id)}
                className="text-right p-4 rounded-lg border border-[#DCE3EC] dark:border-slate-800 hover:border-[#1875F0] dark:hover:border-[#60A5FA] transition-colors group"
              >
                <div className="flex items-center justify-end gap-1.5 text-xs text-[#5C6B7A] dark:text-slate-400">
                  <span>Next Chapter</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold text-[#1C2532] dark:text-white group-hover:text-[#1875F0] dark:group-hover:text-[#60A5FA] mt-1">
                  {next.chapterNumber}. {next.title}
                </p>
              </button>
            ) : (
              <div />
            )}
          </nav>
        </main>

        {/* Right Sticky "On This Page" Table of Contents */}
        <aside
          aria-label="On this page"
          className="hidden xl:block w-60 shrink-0 px-5 py-8 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto"
        >
          <p className="text-xs font-semibold text-[#5C6B7A] dark:text-slate-400 mb-3">On this page</p>
          <ul className="space-y-2 border-l border-[#E5EAF0] dark:border-slate-800 pl-3.5">
            {chapter.subsections.map((sub) => {
              const active = activeSubsectionId === sub.id;
              return (
                <li key={sub.id}>
                  <button
                    type="button"
                    onClick={() => scrollToSubsection(sub.id)}
                    className={`text-left text-xs leading-snug transition-colors ${
                      active
                        ? 'font-semibold text-[#1875F0] dark:text-[#60A5FA]'
                        : 'text-[#5C6B7A] dark:text-slate-400 hover:text-[#1C2532] dark:hover:text-white'
                    }`}
                  >
                    {sub.title}
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="mt-8 pt-6 border-t border-[#E5EAF0] dark:border-slate-800 space-y-2.5 text-xs">
            <p className="font-semibold text-[#5C6B7A] dark:text-slate-400">Quick Reference</p>
            <button
              type="button"
              onClick={() => selectChapter('cloud-aws')}
              className="block text-left text-[#3B4859] dark:text-slate-300 hover:text-[#1875F0]"
            >
              AWS ECS &amp; RDS Setup
            </button>
            <button
              type="button"
              onClick={() => selectChapter('cloud-gcp')}
              className="block text-left text-[#3B4859] dark:text-slate-300 hover:text-[#1875F0]"
            >
              Google Cloud Run &amp; GCS
            </button>
            <button
              type="button"
              onClick={() => selectChapter('cloud-azure')}
              className="block text-left text-[#3B4859] dark:text-slate-300 hover:text-[#1875F0]"
            >
              Azure Container Apps
            </button>
            <button
              type="button"
              onClick={() => selectChapter('payments-gateways')}
              className="block text-left text-[#3B4859] dark:text-slate-300 hover:text-[#1875F0]"
            >
              PhonePe &amp; Paytm Setup
            </button>
            <a
              href="/api/docs"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 text-[#1875F0] dark:text-[#60A5FA] hover:underline pt-1 font-semibold"
            >
              <span>Swagger UI (/api/docs)</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
            <a
              href={`${APP_IDENTITY.API_BASE_PATH}/platform/openapi`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 text-[#3B4859] dark:text-slate-300 hover:text-[#1875F0] hover:underline"
            >
              <span>OpenAPI 3.1 JSON</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
        </aside>
      </div>
    </div>
  );
}

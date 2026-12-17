import {
  BarChart3,
  BookOpen,
  Boxes,
  Building2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  LogOut,
  Menu,
  Moon,
  Package,
  Palette,
  Plus,
  ScanBarcode,
  Settings,
  Shield,
  ShoppingCart,
  Sparkles,
  Sun,
  Tag,
  Truck,
  Users,
  Webhook,
  X,
} from 'lucide-react';
import { Suspense, lazy, useEffect, useState } from 'react';
import { StoreVizeLogo } from '../../components/ui/Primitives';
import { apiRequest, getStorefrontLaunchUrl } from '../../lib/api';
import type { Store } from '../../../../shared/types';
import { type AdminSection, useAppStore } from '../../store/useAppStore';

// Lazy-load admin modules so Recharts & heavy studios only load when opened
const OverviewSection = lazy(() => import('./OverviewSection').then((m) => ({ default: m.OverviewSection })));
const CatalogSection = lazy(() => import('./CatalogSection').then((m) => ({ default: m.CatalogSection })));
const OrdersReturnsSection = lazy(() =>
  import('./OrdersReturnsSection').then((m) => ({ default: m.OrdersReturnsSection })),
);
const PosSection = lazy(() => import('./PosSection').then((m) => ({ default: m.PosSection })));
const InventorySuppliersSection = lazy(() =>
  import('./InventorySuppliersSection').then((m) => ({ default: m.InventorySuppliersSection })),
);
const CustomersSupportSection = lazy(() =>
  import('./CustomersSupportSection').then((m) => ({ default: m.CustomersSupportSection })),
);
const MarketingContentSection = lazy(() =>
  import('./MarketingContentSection').then((m) => ({ default: m.MarketingContentSection })),
);
const B2bSubscriptionsSection = lazy(() =>
  import('./B2bSubscriptionsSection').then((m) => ({ default: m.B2bSubscriptionsSection })),
);
const ThemeBuilderSection = lazy(() =>
  import('./ThemeBuilderSection').then((m) => ({ default: m.ThemeBuilderSection })),
);
const DomainsSection = lazy(() =>
  import('./DomainsSection').then((m) => ({ default: m.DomainsSection })),
);
const MarketsSection = lazy(() =>
  import('./MarketsSection').then((m) => ({ default: m.MarketsSection })),
);
const ConnectorsHubSection = lazy(() =>
  import('./ConnectorsHubSection').then((m) => ({ default: m.ConnectorsHubSection })),
);
const IntegrationsAutomationSection = lazy(() =>
  import('./IntegrationsSettingsSection').then((m) => ({ default: m.IntegrationsAutomationSection })),
);
const SettingsSection = lazy(() =>
  import('./IntegrationsSettingsSection').then((m) => ({ default: m.SettingsSection })),
);
const IndustryConfigSection = lazy(() =>
  import('./IndustryConfigSection').then((m) => ({ default: m.IndustryConfigSection })),
);

interface NavGroup {
  heading: string;
  items: { id: AdminSection; label: string; icon: typeof BarChart3 }[];
}

// Control Panel navigation taxonomy
const NAV_GROUPS: NavGroup[] = [
  {
    heading: 'Store Management',
    items: [
      { id: 'overview', label: 'Dashboard', icon: BarChart3 },
      { id: 'orders', label: 'My Sales & Orders', icon: ShoppingCart },
      { id: 'catalog', label: 'Catalog & Products', icon: Package },
      { id: 'inventory', label: 'Inventory & Suppliers', icon: Boxes },
      { id: 'customers', label: 'Customers & Inbox', icon: Users },
      { id: 'marketing', label: 'Marketing & Gift Cards', icon: Tag },
      { id: 'b2b', label: 'B2B & Subscriptions', icon: Building2 },
    ],
  },
  {
    heading: 'Sales Channels',
    items: [
      { id: 'themes', label: 'Website (Instant Site)', icon: Palette },
      { id: 'domains', label: 'Domains & DNS', icon: Globe },
      { id: 'connectors', label: 'Marketplaces & Logistics', icon: Truck },
      { id: 'pos', label: 'Point of Sale (POS)', icon: ScanBarcode },
    ],
  },
  {
    heading: 'Configuration',
    items: [
      { id: 'industry', label: 'Industry & Attributes', icon: Sparkles },
      { id: 'integrations', label: 'Payment, API & Flows', icon: Webhook },
      { id: 'markets', label: 'Markets & Localization', icon: Globe },
      { id: 'settings', label: 'Settings & Team', icon: Settings },
    ],
  },
];

const FLAT_NAV = NAV_GROUPS.flatMap((g) => g.items);

export function AdminLayout({ section }: { section: AdminSection }) {
  const { user, stores, activeStoreId, setActiveStoreId, setStores, setView, darkMode, toggleDarkMode, clearSession, pushToast } =
    useAppStore();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [envMode, setEnvMode] = useState<'sandbox' | 'production'>('sandbox');
  const [switchingEnv, setSwitchingEnv] = useState(false);

  useEffect(() => {
    apiRequest<{ mode: 'sandbox' | 'production' }>('/auth/mode')
      .then((res) => setEnvMode(res.mode))
      .catch(() => undefined);
  }, []);

  const activeStore = stores.find((s) => s.id === activeStoreId) ?? stores[0] ?? null;

  const handleStoreUpdated = (updated: Store) => {
    setStores(stores.map((s) => (s.id === updated.id ? updated : s)));
  };

  const handleSignOut = () => {
    void apiRequest('/auth/logout', { method: 'POST' }).catch(() => undefined).finally(() => clearSession());
  };

  const currentStoreEnv: 'sandbox' | 'production' = activeStore?.environmentMode ?? envMode;

  const handleSwitchEnvironment = async (nextMode: 'sandbox' | 'production') => {
    if (!activeStore || switchingEnv || currentStoreEnv === nextMode) return;
    setSwitchingEnv(true);
    try {
      const res = await apiRequest<{ store: Store; mode: 'sandbox' | 'production' }>(
        `/auth/stores/${activeStore.id}/environment`,
        {
          method: 'PATCH',
          body: JSON.stringify({ mode: nextMode }),
        },
      );
      handleStoreUpdated(res.store);
      setEnvMode(res.mode);
      pushToast(
        'success',
        res.mode === 'production'
          ? `Switched "${activeStore.name}" to PRODUCTION mode — live gateways & real channel syncs active.`
          : `Switched "${activeStore.name}" to SANDBOX mode — safe test gateways & connectors active.`,
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to switch environment mode.');
    } finally {
      setSwitchingEnv(false);
    }
  };

  if (!user) {
    return (
      <main id="main-content" className="min-h-screen flex flex-col items-center justify-center bg-[#F4F6F9] dark:bg-slate-950 p-6 gap-4">
        <StoreVizeLogo />
        <p className="text-sm text-[#5C6B7A] dark:text-slate-300">Please sign in to access your StoreVize Control Panel.</p>
        <button
          type="button"
          onClick={() => setView({ name: 'auth', mode: 'login' })}
          className="px-5 py-2.5 text-sm font-semibold bg-[#1875F0] hover:bg-[#1261C9] text-white rounded-md"
        >
          Sign In
        </button>
      </main>
    );
  }

  if (!activeStore) {
    return (
      <main id="main-content" className="min-h-screen flex flex-col items-center justify-center bg-[#F4F6F9] dark:bg-slate-950 p-6 gap-4">
        <StoreVizeLogo />
        <p className="text-sm text-[#5C6B7A] dark:text-slate-300">No store created yet for this merchant account.</p>
        <button
          type="button"
          onClick={() => setView({ name: 'onboarding' })}
          className="px-5 py-2.5 text-sm font-semibold bg-[#1875F0] hover:bg-[#1261C9] text-white rounded-md"
        >
          Launch Store Creation Wizard
        </button>
      </main>
    );
  }

  const currentNav = FLAT_NAV.find((n) => n.id === section) ?? FLAT_NAV[0];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#1F2A37] text-slate-200">
      {/* StoreVize Control Panel Brand Row */}
      <div className="h-14 px-4 border-b border-slate-700/70 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setView({ name: 'landing' })}
          aria-label="Go to StoreVize Home"
          className="truncate text-left"
        >
          <StoreVizeLogo inverted compact={collapsed} />
        </button>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          className="hidden lg:inline-flex p-1.5 rounded text-slate-400 hover:text-white hover:bg-white/10"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded text-slate-400 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Active Store Switcher */}
      {!collapsed && (
        <div className="p-3.5 border-b border-slate-700/70 space-y-2 bg-[#19222D]">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
            <span>My Store ({stores.length})</span>
            <button
              type="button"
              onClick={() => window.open(getStorefrontLaunchUrl(activeStore.slug, activeStore.customDomain), '_blank', 'noopener')}
              className="text-[#60A5FA] hover:text-white inline-flex items-center gap-1"
            >
              Visit <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
          <div className="flex gap-1.5">
            <select
              id="admin-store-select"
              aria-label="Select store"
              value={activeStore.id}
              onChange={(e) => setActiveStoreId(e.target.value)}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-semibold rounded bg-[#263343] border border-slate-600/80 text-white focus:outline-none focus:ring-1 focus:ring-[#1875F0]"
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              title="Create another store"
              aria-label="Create another store"
              onClick={() => setView({ name: 'onboarding' })}
              className="p-1.5 rounded bg-[#263343] border border-slate-600/80 text-slate-200 hover:bg-[#1875F0] hover:border-[#1875F0] transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Grouped Navigation Menu + Utility Actions */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        <nav aria-label="Control panel navigation" className="px-2.5 py-3 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading} className="space-y-0.5">
              {!collapsed && (
                <p className="px-3 pb-1.5 text-[11px] font-semibold tracking-wide text-slate-400">
                  {group.heading}
                </p>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = item.id === section;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    onClick={() => {
                      setView({ name: 'admin', section: item.id });
                      setMobileMenuOpen(false);
                    }}
                    title={collapsed ? item.label : undefined}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-[13px] font-medium transition-colors ${
                      active
                        ? 'bg-[#1875F0] text-white shadow-sm'
                        : 'text-slate-300 hover:bg-white/8 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Utility Actions */}
        <div className="p-2.5 border-t border-slate-700/70 space-y-1 bg-[#19222D]">
          {user.platformRole === 'super_admin' && (
            <button
              type="button"
              onClick={() => setView({ name: 'platform' })}
              aria-label={collapsed ? 'Platform Admin' : undefined}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-semibold text-[#FCE277] hover:bg-white/8 transition-colors"
            >
              <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
              {!collapsed && <span>Platform Admin</span>}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setView({ name: 'docs', returnToAdminSection: section });
              setMobileMenuOpen(false);
            }}
            aria-label={collapsed ? 'Documentation & Guides' : undefined}
            title={collapsed ? 'Documentation & Guides' : undefined}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium text-slate-300 hover:bg-white/8 hover:text-white transition-colors"
          >
            <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span>Documentation &amp; Guides</span>}
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            aria-label={collapsed ? 'Sign Out' : undefined}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium text-slate-300 hover:bg-white/8 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F6F9] dark:bg-slate-950 text-[#1C2532] dark:text-slate-100 flex">
      {/* Desktop Control Panel Dark Navy Sidebar */}
      <aside
        aria-label="Store sidebar"
        className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-screen border-r border-slate-800 transition-all duration-200 ${
          collapsed ? 'w-16' : 'w-64'
        }`}
      >
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div role="dialog" aria-modal="true" aria-label="Mobile navigation" className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-68 max-w-[85vw] h-full shadow-2xl">{renderSidebarContent()}</div>
          <button
            type="button"
            aria-label="Close menu backdrop"
            className="flex-1 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Right Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Crisp Top Bar */}
        <header className="sticky top-0 z-20 h-14 px-4 sm:px-6 border-b border-[#DCE3EC] dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-1.5 rounded-md text-[#3B4859] dark:text-slate-300 hover:bg-[#EEF2F7] dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="text-xs text-[#5C6B7A] dark:text-slate-400 truncate">
              <span className="font-semibold text-[#1C2532] dark:text-slate-100">{activeStore.name}</span>
              <span className="mx-1.5" aria-hidden="true">/</span>
              <span>{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div
              role="group"
              aria-label="Store Environment Mode"
              className="hidden md:inline-flex items-center rounded-md border border-[#DCE3EC] dark:border-slate-700 bg-[#F4F6F9] dark:bg-slate-800 p-0.5 text-[11px] font-semibold"
            >
              <button
                type="button"
                disabled={switchingEnv}
                onClick={() => void handleSwitchEnvironment('sandbox')}
                className={`px-2.5 py-1 rounded transition-colors ${
                  currentStoreEnv === 'sandbox'
                    ? 'bg-amber-500 text-white shadow-sm'
                    : 'text-[#5C6B7A] dark:text-slate-400 hover:text-[#1C2532] dark:hover:text-white'
                }`}
              >
                Sandbox
              </button>
              <button
                type="button"
                disabled={switchingEnv}
                onClick={() => void handleSwitchEnvironment('production')}
                className={`px-2.5 py-1 rounded transition-colors ${
                  currentStoreEnv === 'production'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-[#5C6B7A] dark:text-slate-400 hover:text-[#1C2532] dark:hover:text-white'
                }`}
              >
                Production
              </button>
            </div>
            <button
              type="button"
              onClick={() => setView({ name: 'docs', returnToAdminSection: section })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-[#DCE3EC] dark:border-slate-700 text-[#3B4859] dark:text-slate-200 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Docs</span>
            </button>
            <button
              type="button"
              onClick={() => window.open(getStorefrontLaunchUrl(activeStore.slug, activeStore.customDomain), '_blank', 'noopener')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-[#1875F0] hover:bg-[#1261C9] text-white transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">View Storefront</span>
              <span className="sm:hidden">Store</span>
            </button>
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-md border border-[#DCE3EC] dark:border-slate-700 text-[#5C6B7A] dark:text-slate-300 hover:bg-[#F4F6F9] dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            </button>
            <div className="hidden md:flex flex-col text-right leading-tight">
              <span className="text-xs font-semibold text-[#1C2532] dark:text-slate-100">{user.name}</span>
              <span className="text-[11px] text-[#5C6B7A] dark:text-slate-400">
                {user.storeRoles[activeStore.id] || 'owner'} · {activeStore.defaultCurrency}
              </span>
            </div>
          </div>
        </header>

        {/* Main Panel Viewport */}
        <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto focus:outline-none">
          <Suspense
            fallback={
              <div role="status" className="py-12 text-center text-sm text-[#5C6B7A] dark:text-slate-400">
                Loading {currentNav.label}…
              </div>
            }
          >
            {section === 'overview' && <OverviewSection store={activeStore} />}
            {section === 'catalog' && <CatalogSection store={activeStore} />}
            {section === 'orders' && <OrdersReturnsSection store={activeStore} />}
            {section === 'pos' && <PosSection store={activeStore} />}
            {section === 'inventory' && <InventorySuppliersSection store={activeStore} />}
            {section === 'customers' && <CustomersSupportSection store={activeStore} />}
            {section === 'marketing' && <MarketingContentSection store={activeStore} />}
            {section === 'b2b' && <B2bSubscriptionsSection store={activeStore} />}
            {section === 'themes' && <ThemeBuilderSection store={activeStore} onStoreUpdated={handleStoreUpdated} />}
            {section === 'domains' && <DomainsSection store={activeStore} onStoreUpdated={handleStoreUpdated} />}
            {section === 'markets' && <MarketsSection store={activeStore} onStoreUpdated={handleStoreUpdated} />}
            {section === 'connectors' && <ConnectorsHubSection store={activeStore} />}
            {section === 'industry' && <IndustryConfigSection store={activeStore} onStoreUpdated={handleStoreUpdated} />}
            {section === 'integrations' && <IntegrationsAutomationSection store={activeStore} />}
            {section === 'settings' && <SettingsSection store={activeStore} onStoreUpdated={handleStoreUpdated} />}
          </Suspense>
        </main>
      </div>
    </div>
  );
}

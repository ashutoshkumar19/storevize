import {
  ArrowRight,
  BarChart3,
  Check,
  ExternalLink,
  Globe,
  ScanBarcode,
  ShoppingBag,
  Store as StoreIcon,
  Tag,
  Terminal,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { StoreVizeLogo, SafeImage } from '../components/ui/Primitives';
import { apiRequest, getStorefrontLaunchUrl } from '../lib/api';
import { APP_IDENTITY } from '../../../shared/constants';
import { useAppStore } from '../store/useAppStore';

const HERO_IMG = '/src/assets/images/hero_architectural_lamp_1797113686844.jpg';
const THEME_PREVIEWS = [
  {
    id: 'kashi-brass-silk',
    name: 'Kashi Silk & Brass',
    palette: 'Indic Traditional · Temple Sand & Sindoor · Heritage Arch',
    img: '/src/assets/images/product_linen_coat_1797113688925.jpg',
  },
  {
    id: 'amalfi-limonata',
    name: 'Amalfi Limonata',
    palette: 'Continental Aesthetic · Majolica Cobalt & Citrus · Bento',
    img: '/src/assets/images/product_espresso_kettle_1797113688363.jpg',
  },
  {
    id: 'cyber-robotics',
    name: 'Aether Robotics',
    palette: 'Modern Tech · Obsidian Dark & Cyan · Spec Comparison',
    img: '/src/assets/images/product_studio_headphones_1797113688289.jpg',
  },
  {
    id: 'minimal-luxury',
    name: 'Minimal Luxury',
    palette: 'Warm Alabaster · Cormorant Serif · Gallery Grid',
    img: '/src/assets/images/hero_architectural_lamp_1797113686844.jpg',
  },
  {
    id: 'kyoto-ryokan',
    name: 'Kyoto Ryokan',
    palette: 'Traditional Minimal · Washi Paper & Sumi Ink · Editorial',
    img: '/src/assets/images/product_ceramic_vessel_1797113688658.jpg',
  },
  {
    id: 'nordic-saas-digital',
    name: 'Fjord Digital Studio',
    palette: 'Modern Digital · Cobalt & Violet · Bento Mosaic',
    img: '/src/assets/images/product_wool_throw_1797113687801.jpg',
  },
];

interface PublicStoreSummary {
  id: string;
  name: string;
  slug: string;
  tagline: string;
  activeThemeId: string;
  defaultCurrency: string;
  productCount: number;
}

export function LandingPage() {
  const { setView, user } = useAppStore();
  const [stores, setStores] = useState<PublicStoreSummary[]>([]);

  useEffect(() => {
    apiRequest<{ stores: PublicStoreSummary[] }>('/storefront')
      .then((res) => setStores(res.stores))
      .catch(() => undefined);
  }, []);

  const enterWorkspace = (target: 'admin' | 'platform' = 'admin') => {
    if (user) {
      setView(target === 'platform' ? { name: 'platform' } : { name: 'admin', section: 'overview' });
      return;
    }
    setView({ name: 'auth', mode: 'register' });
  };

  const openPublishedStorefront = (slug?: string) => {
    const targetSlug = slug || stores[0]?.slug;
    if (targetSlug) {
      window.open(getStorefrontLaunchUrl(targetSlug), '_blank', 'noopener,noreferrer');
      return;
    }
    setView({ name: 'auth', mode: 'register' });
  };

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-[#1C2532] dark:text-slate-100">
      {/* Strict 3-Zone Ecwid-Style Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-[#E5EAF0] dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setView({ name: 'landing' })}
            className="whitespace-nowrap shrink-0"
          >
            <StoreVizeLogo />
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-[#3B4859] dark:text-slate-300">
            <a href="#sell-anywhere" className="hover:text-[#1875F0] transition-colors whitespace-nowrap shrink-0">
              Sell
            </a>
            <a href="#themes" className="hover:text-[#1875F0] transition-colors whitespace-nowrap shrink-0">
              Instant Site
            </a>
            <a href="#self-hosting" className="hover:text-[#1875F0] transition-colors whitespace-nowrap shrink-0">
              Self-Host
            </a>
            <button
              type="button"
              onClick={() => setView({ name: 'docs' })}
              className="hover:text-[#1875F0] transition-colors whitespace-nowrap shrink-0"
            >
              Docs
            </button>
            <button
              type="button"
              onClick={() => setView({ name: 'auth', mode: 'login' })}
              className="hover:text-[#1875F0] transition-colors whitespace-nowrap shrink-0"
            >
              Login
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => enterWorkspace('admin')}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1875F0] hover:bg-[#1261C9] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {user ? 'Control Panel' : 'Create Your Store'}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        {/* Ecwid Iconic Bold Hero */}
        <section className="max-w-7xl mx-auto px-6 pt-14 pb-16 lg:pt-20 lg:pb-24">
          <div className="max-w-3xl mx-auto text-center">
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-extrabold tracking-tight text-[#1C2532] dark:text-white leading-[1.06]">
              Start selling online for free with StoreVize
            </h1>
            <p className="text-base sm:text-lg text-[#5C6B7A] dark:text-slate-400 mt-5 leading-relaxed max-w-2xl mx-auto">
              Set up your StoreVize store once and easily sync and sell across your Instant Site, existing websites, marketplaces, B2B wholesale accounts, and in-person POS — with zero transaction fees.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => enterWorkspace('admin')}
                className="inline-flex items-center gap-2 px-7 py-3.5 text-sm font-bold text-white bg-[#1875F0] hover:bg-[#1261C9] rounded-md transition-colors whitespace-nowrap shadow-sm"
              >
                {user ? 'Open Merchant Control Panel' : 'Register & Launch Store'}
                <ArrowRight className="w-4 h-4" />
              </button>
              {stores.length > 0 ? (
                <button
                  type="button"
                  onClick={() => openPublishedStorefront()}
                  className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-[#1C2532] dark:text-slate-100 bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                >
                  Open Live Storefront (:3100)
                  <ExternalLink className="w-4 h-4" />
                </button>
              ) : (
                <a
                  href="#themes"
                  className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-[#1C2532] dark:text-slate-100 bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                >
                  Explore Themes
                  <ArrowRight className="w-4 h-4" />
                </a>
              )}
            </div>

            <p className="mt-4 text-xs text-[#6B7A8C] dark:text-slate-400">
              GPL-3.0 Open Source · NestJS &amp; PostgreSQL · Self-host in minutes ·{' '}
              <button
                type="button"
                onClick={() => setView({ name: 'auth', mode: 'login' })}
                className="font-semibold text-[#1875F0] hover:underline"
              >
                Sign in to existing store
              </button>
            </p>
          </div>

          {/* Signature Ecwid Warm-Yellow Framed Showcase Canvas */}
          <div className="mt-12 rounded-2xl bg-[#FCE277] dark:bg-slate-900 p-5 sm:p-8 lg:p-10 border border-[#F0D157] dark:border-slate-800">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left: Mini Ecwid Control Panel Preview Card */}
              <div className="lg:col-span-5 bg-[#1F2A37] text-white rounded-xl p-6 flex flex-col justify-between shadow-lg">
                <div>
                  <div className="flex items-center justify-between pb-4 border-b border-slate-700/80">
                    <StoreVizeLogo inverted />
                    <span className="text-xs text-slate-400 font-mono-tabular">Control Panel</span>
                  </div>
                  <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Live Multi-Store Control
                  </p>
                  <h2 className="font-display text-xl font-bold mt-1.5 leading-snug">
                    One unified dashboard for web, POS &amp; wholesale
                  </h2>
                  <div className="mt-5 grid grid-cols-3 gap-3">
                    <div className="p-3 rounded-md bg-slate-800/80 border border-slate-700/70">
                      <p className="font-mono-tabular text-lg font-bold text-white">100</p>
                      <p className="text-[11px] text-slate-300 mt-0.5">Themes</p>
                    </div>
                    <div className="p-3 rounded-md bg-slate-800/80 border border-slate-700/70">
                      <p className="font-mono-tabular text-lg font-bold text-white">22</p>
                      <p className="text-[11px] text-slate-300 mt-0.5">Connectors</p>
                    </div>
                    <div className="p-3 rounded-md bg-slate-800/80 border border-slate-700/70">
                      <p className="font-mono-tabular text-lg font-bold text-[#4ADE80]">₹0</p>
                      <p className="text-[11px] text-slate-300 mt-0.5">Tx Fees</p>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-700/80 space-y-2.5">
                  <p className="text-xs text-slate-300 font-medium">
                    {stores.length > 0 ? 'Published storefronts on this instance (opens in new tab on :3100):' : 'Sandbox & Production isolation built in:'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {stores.length > 0 ? (
                      stores.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => openPublishedStorefront(s.slug)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/10 hover:bg-[#1875F0] text-white rounded-md transition-colors whitespace-nowrap"
                        >
                          <StoreIcon className="w-3.5 h-3.5" />
                          {s.name}
                        </button>
                      ))
                    ) : (
                      <button
                        type="button"
                        onClick={() => setView({ name: 'auth', mode: 'login' })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/10 hover:bg-[#1875F0] text-white rounded-md transition-colors whitespace-nowrap"
                      >
                        <StoreIcon className="w-3.5 h-3.5" />
                        Sign In to Your Store
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Right: Framed Instant Site Storefront Visual */}
              <div className="lg:col-span-7 bg-white dark:bg-slate-950 rounded-xl overflow-hidden shadow-lg border border-black/10 flex flex-col">
                <div className="px-4 py-2.5 bg-[#F4F6F9] dark:bg-slate-900 border-b border-[#E5EAF0] dark:border-slate-800 flex items-center justify-between text-xs text-[#5C6B7A]">
                  <span className="font-mono-tabular">localhost:3100/?store=your-brand</span>
                  <span className="font-semibold text-[#1875F0]">Dedicated Storefront Port · Custom Domains</span>
                </div>
                <div className="flex-1 min-h-[280px] relative">
                  <SafeImage
                    src={HERO_IMG}
                    alt="Alder & Loom storefront powered by StoreVize Instant Site"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Ecwid Signature Alternating Editorial Story Sections */}
        <section id="sell-anywhere" className="border-t border-[#E5EAF0] dark:border-slate-800 py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-6 space-y-20">
            {/* Block 1: Sell Anywhere */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-5 space-y-4">
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1C2532] dark:text-white leading-tight">
                  Sell anywhere
                </h2>
                <p className="text-base text-[#5C6B7A] dark:text-slate-400 leading-relaxed">
                  Launch a standalone Instant Site, embed your catalog on any website with one script tag, take in-person payments with the built-in POS register, and sync marketplaces from a single inventory ledger.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      user ? setView({ name: 'admin', section: 'pos' }) : setView({ name: 'docs', chapterId: 'orders-inventory-pos' })
                    }
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1875F0] hover:bg-[#1261C9] rounded-md transition-colors"
                  >
                    {user ? 'Open Omnichannel POS' : 'Explore POS & Channels Docs'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="pt-5 border-t border-[#E5EAF0] dark:border-slate-800 grid grid-cols-2 gap-4 text-xs text-[#5C6B7A] dark:text-slate-400">
                  <div>
                    <p className="font-bold text-[#1C2532] dark:text-white">Point of Sale</p>
                    <p className="mt-1">Barcode lookup, cash/card split tender &amp; instant stock deduction.</p>
                  </div>
                  <div>
                    <p className="font-bold text-[#1C2532] dark:text-white">Embeddable Store</p>
                    <p className="mt-1">Drop StoreVize into WordPress, Webflow, or static HTML sites.</p>
                  </div>
                </div>
              </div>
              <div className="lg:col-span-7 rounded-2xl bg-[#E8F4EE] dark:bg-slate-900 border border-[#CCE8DA] dark:border-slate-800 p-7 sm:p-9">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    { icon: Globe, title: '100 Instant Site Themes', desc: 'Traditional, Aesthetic, Modern, Indic & Continental themes with full 5-color palette, drag-and-drop builder & 9 UI libraries.' },
                    { icon: ScanBarcode, title: 'Product Videos & POS QR', desc: 'Upload product images & MP4/WebM videos, barcode POS, PhonePe/Paytm UPI QR & split tender.' },
                    { icon: ShoppingBag, title: 'Live Gateways + Key Tests', desc: 'PhonePe, Paytm, Razorpay, Stripe & PayPal with built-in Sandbox/Production toggle and live key diagnostics.' },
                    { icon: StoreIcon, title: '22 OAuth2 Channel Connectors', desc: 'Amazon, Flipkart, Myntra, Nykaa, Shiprocket, Delhivery, Blue Dart, FedEx & more with real live sync.' },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.title} className="bg-white dark:bg-slate-950 p-5 rounded-lg border border-[#DCE3EC] dark:border-slate-800">
                        <Icon className="w-5 h-5 text-[#008A4B]" />
                        <h3 className="font-display text-sm font-bold text-[#1C2532] dark:text-white mt-3">{item.title}</h3>
                        <p className="text-xs text-[#5C6B7A] dark:text-slate-400 mt-1.5 leading-relaxed">{item.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Block 2: Grow Faster */}
            <div id="grow-faster" className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-7 order-2 lg:order-1 rounded-2xl bg-[#FFF4CC] dark:bg-slate-900 border border-[#F5E099] dark:border-slate-800 p-7 sm:p-9">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    { title: 'Coupons & Automatic Promos', desc: 'Percentage, fixed, BOGO, and free-shipping thresholds.' },
                    { title: 'Digital Gift Cards', desc: 'Partial balance redemption ledger and instant issuance.' },
                    { title: 'B2B Wholesale & Quotes', desc: 'Company accounts, Net-30 terms, and 1-click quote-to-order.' },
                    { title: 'Recurring Subscriptions', desc: 'Weekly, monthly, and annual plans with dunning controls.' },
                  ].map((item) => (
                    <div key={item.title} className="bg-white dark:bg-slate-950 p-5 rounded-lg border border-[#DCE3EC] dark:border-slate-800">
                      <Tag className="w-5 h-5 text-[#B45309]" />
                      <h3 className="font-display text-sm font-bold text-[#1C2532] dark:text-white mt-3">{item.title}</h3>
                      <p className="text-xs text-[#5C6B7A] dark:text-slate-400 mt-1.5 leading-relaxed">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="lg:col-span-5 order-1 lg:order-2 space-y-4">
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1C2532] dark:text-white leading-tight">
                  Grow faster
                </h2>
                <p className="text-base text-[#5C6B7A] dark:text-slate-400 leading-relaxed">
                  Convert browsers into repeat buyers with built-in discount rules, digital gift cards, volume pricing tiers, automated workflow triggers, and full multi-currency &amp; multilingual storefronts.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      user ? setView({ name: 'admin', section: 'marketing' }) : setView({ name: 'docs', chapterId: 'b2b-growth-gdpr' })
                    }
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1875F0] hover:bg-[#1261C9] rounded-md transition-colors"
                  >
                    {user ? 'Open Marketing & B2B' : 'Explore Marketing & B2B Docs'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Block 3: Manage Simply */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-5 space-y-4">
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1C2532] dark:text-white leading-tight">
                  Manage simply
                </h2>
                <p className="text-base text-[#5C6B7A] dark:text-slate-400 leading-relaxed">
                  Control inventory across warehouses, receive supplier purchase orders, process partial refunds &amp; RMA returns, and inspect real database-backed revenue analytics from StoreVize&apos;s clean Control Panel.
                </p>
                <ul className="space-y-2 text-sm text-[#3B4859] dark:text-slate-300 pt-1">
                  {[
                    'Strict PostgreSQL Row-Level Security tenant isolation',
                    'Documented OpenAPI 3.1 REST API & SSRF-safe webhooks',
                    'Multi-warehouse ATP calculations & low-stock alerts',
                  ].map((line) => (
                    <li key={line} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#1875F0] shrink-0 mt-0.5" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="lg:col-span-7 rounded-2xl bg-[#EBF3FF] dark:bg-slate-900 border border-[#C9DFFA] dark:border-slate-800 p-7 sm:p-9">
                <div className="bg-white dark:bg-slate-950 rounded-xl border border-[#DCE3EC] dark:border-slate-800 p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <BarChart3 className="w-5 h-5 text-[#1875F0]" />
                      <span className="font-display text-sm font-bold text-[#1C2532] dark:text-white">
                        Live Operations Overview
                      </span>
                    </div>
                    <span className="text-xs font-mono-tabular text-[#5C6B7A]">PostgreSQL + NestJS</span>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-md bg-[#F4F6F9] dark:bg-slate-900">
                      <p className="text-[11px] text-[#5C6B7A]">Order Workflow</p>
                      <p className="text-sm font-bold text-[#1C2532] dark:text-white mt-1">State Machine</p>
                    </div>
                    <div className="p-3.5 rounded-md bg-[#F4F6F9] dark:bg-slate-900">
                      <p className="text-[11px] text-[#5C6B7A]">Inventory Sync</p>
                      <p className="text-sm font-bold text-[#1C2532] dark:text-white mt-1">Multi-Location</p>
                    </div>
                    <div className="p-3.5 rounded-md bg-[#F4F6F9] dark:bg-slate-900">
                      <p className="text-[11px] text-[#5C6B7A]">Customer CRM</p>
                      <p className="text-sm font-bold text-[#1C2532] dark:text-white mt-1">Inbox &amp; Loyalty</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Six Switchable Instant Site Themes */}
        <section id="themes" className="border-t border-[#E5EAF0] dark:border-slate-800 bg-[#F4F6F9] dark:bg-slate-900/40 py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#1C2532] dark:text-white">
                  100 Instant Site themes, switchable in one click
                </h2>
                <p className="text-sm sm:text-base text-[#5C6B7A] dark:text-slate-400 mt-2 max-w-2xl">
                  Traditional, Aesthetic, Modern, Indic &amp; Continental designs — from Kashi Silk &amp; Brass and Amalfi Limonata to Aether Robotics and Kyoto Ryokan — with configurable color palettes, drag-and-drop sections, and 9 UI libraries.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  user ? setView({ name: 'admin', section: 'themes' }) : setView({ name: 'docs', chapterId: 'themes-instant-site' })
                }
                className="text-sm font-semibold text-[#1875F0] hover:underline whitespace-nowrap shrink-0"
              >
                {user ? 'Open Instant Site Studio →' : 'Read Theme Builder Guide →'}
              </button>
            </div>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {THEME_PREVIEWS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() =>
                    user
                      ? setView({ name: 'admin', section: 'themes' })
                      : stores[0]
                        ? openPublishedStorefront(stores[0].slug)
                        : setView({ name: 'docs', chapterId: 'themes-instant-site' })
                  }
                  className="group text-left bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-lg overflow-hidden hover:border-[#1875F0] transition-colors"
                >
                  <div className="aspect-[4/3] overflow-hidden bg-[#EEF2F7] dark:bg-slate-800">
                    <SafeImage
                      src={t.img}
                      alt={`${t.name} theme preview`}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <div className="p-4">
                    <p className="font-display text-base font-bold text-[#1C2532] dark:text-white group-hover:text-[#1875F0] transition-colors">
                      {t.name}
                    </p>
                    <p className="text-xs text-[#5C6B7A] dark:text-slate-400 mt-1">{t.palette}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Self-Hosting & Platform Admin Band (Ecwid Dark Navy) */}
        <section id="self-hosting" className="bg-[#1F2A37] text-white py-16">
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#60A5FA]">Self-Hosted Open Source</p>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-2">
                Deploy StoreVize on your own server with one Docker Compose command
              </h2>
              <p className="text-sm sm:text-base text-slate-300 mt-3 max-w-xl leading-relaxed">
                Includes separate React SPA &amp; NestJS API containers, background job worker, PostgreSQL 16 with RLS migrations, Redis 7, Silo (S3-compatible) object storage, and Nginx reverse proxy — deploy locally or on AWS, Google Cloud (GCS), and Azure.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setView({ name: 'docs', chapterId: 'local-setup' })}
                  className="px-5 py-2.5 text-sm font-semibold bg-[#1875F0] hover:bg-[#1261C9] text-white rounded-md transition-colors whitespace-nowrap"
                >
                  Read Setup &amp; Cloud Docs
                </button>
                <button
                  type="button"
                  onClick={() =>
                    user ? setView({ name: 'platform' }) : setView({ name: 'auth', mode: 'login' })
                  }
                  className="px-5 py-2.5 text-sm font-semibold text-white border border-slate-600 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                >
                  Platform Admin Login
                </button>
                <a
                  href="/api/docs"
                  target="_blank"
                  rel="noreferrer"
                  className="px-5 py-2.5 text-sm font-semibold text-white border border-slate-600 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                >
                  Swagger UI (/api/docs)
                </a>
                <a
                  href={`${APP_IDENTITY.API_BASE_PATH}/platform/openapi`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-5 py-2.5 text-sm font-semibold text-white border border-slate-600 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                >
                  OpenAPI 3.1 JSON
                </a>
              </div>
            </div>
            <div className="lg:col-span-5 bg-[#151D27] border border-slate-700 rounded-lg p-5 font-mono-tabular text-xs text-slate-300">
              <div className="flex items-center gap-2 text-slate-400 pb-3 border-b border-slate-800">
                <Terminal className="w-4 h-4" />
                <span>Self-Host Quickstart</span>
              </div>
              <pre className="mt-3 overflow-x-auto leading-relaxed">
{`cp .env.example .env
docker compose up -d --build

# Services provisioned:
# - backend          (NestJS API :3000)
# - frontend         (React SPA :8080)
# - worker           (SMTP & Webhook Processor)
# - postgres:16      (Primary DB + RLS)
# - redis:7          (Cache, Idempotency & Revocation)
# - silo             (pgsty/silo S3 :9000)
# - vault            (HashiCorp Vault :8200)
# - nginx            (Edge Proxy :80 & Storefront :3100)`}
              </pre>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E5EAF0] dark:border-slate-800 bg-white dark:bg-slate-950 py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5C6B7A] dark:text-slate-400">
          <div className="flex items-center gap-3">
            <StoreVizeLogo />
            <span>· Open-Source Commerce Platform · GNU GPL v3.0 License</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => setView({ name: 'docs' })} className="hover:text-[#1875F0] font-semibold">
              Documentation &amp; Guides
            </button>
            <button type="button" onClick={() => setView({ name: 'auth', mode: 'login' })} className="hover:text-[#1875F0]">
              Merchant Login
            </button>
            <a href="/api/docs" target="_blank" rel="noreferrer" className="hover:text-[#1875F0]">
              Swagger API Docs
            </a>
            <button
              type="button"
              onClick={() => (user ? setView({ name: 'platform' }) : setView({ name: 'auth', mode: 'login' }))}
              className="hover:text-[#1875F0]"
            >
              Platform Admin
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

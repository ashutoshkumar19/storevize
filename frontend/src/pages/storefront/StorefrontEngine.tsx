import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Globe,
  Heart,
  Layers,
  LogOut,
  MapPin,
  Minus,
  Package,
  PlayCircle,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Star,
  Tag,
  Trash2,
  Truck,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SafeImage } from '../../components/ui/Primitives';
import { CompatibilityFinderBar, DynamicFacetSidebar } from '../../components/storefront/DynamicFacetFilterBar';
import { IndustryPdpModules } from '../../components/storefront/IndustryPdpModules';
import { RegionSelectorPopover } from '../../components/storefront/RegionSelectorPopover';
import { ShopperAccountPortal, type ShopperPortalTab } from '../../components/storefront/ShopperAccountPortal';
import { apiRequest } from '../../lib/api';
import { computeRelativeExchangeRate, formatMoney as formatCurrencyMoney, summarizeProductOptions, type CheckoutQuoteResult } from '../../../../shared/commerce-engine';
import { resolveStorefrontLink, sanitizeRichHtml } from '../../../../shared/link-resolver';
import { DIAL_CODE_OPTIONS, WORLD_COUNTRIES } from '../../../../shared/markets-catalog';
import { resolveThemeArchitecture } from '../../../../shared/theme-catalog';
import type {
  Category,
  CmsPage,
  CurrencyRate,
  LinkTargetRef,
  Order,
  PageSection,
  PaymentGatewayConfig,
  Product,
  ProductReview,
  ShippingZone,
  Store,
  StoreIndustryConfig,
  StorefrontNavLink,
  ThemeConfig,
  ThemeId,
} from '../../../../shared/types';
import { useAppStore } from '../../store/useAppStore';
import {
  ALL_THEMES_ALPHABETICAL,
  getContrastTextColor,
  LOCALE_STRINGS,
  radiusClass,
  THEME_DEFINITIONS,
  UI_LIBRARIES,
  type UiLibraryId,
} from './theme-definitions';

interface StorefrontPayload {
  store: Store;
  themeConfig: ThemeConfig;
  industryConfig?: StoreIndustryConfig;
  totalProductCount?: number;
  categories: Category[];
  products: Product[];
  reviews: ProductReview[];
  cmsPages: CmsPage[];
  shippingZones: ShippingZone[];
  paymentGateways: Omit<PaymentGatewayConfig, 'requiredEnvVars'>[];
  currencies: CurrencyRate[];
}

type StorefrontSubPage =
  | { kind: 'home' }
  | { kind: 'catalog'; categoryId?: string }
  | { kind: 'product'; productId: string }
  | { kind: 'checkout' }
  | { kind: 'confirmation'; order: Order }
  | { kind: 'account' }
  | { kind: 'cms'; slug: string };

function subPageToPath(storeSlug: string, page: StorefrontSubPage): string {
  const base = `/s/${encodeURIComponent(storeSlug)}`;
  switch (page.kind) {
    case 'home':
      return base;
    case 'catalog':
      return page.categoryId ? `${base}/catalog?category=${encodeURIComponent(page.categoryId)}` : `${base}/catalog`;
    case 'product':
      return `${base}/products/${encodeURIComponent(page.productId)}`;
    case 'checkout':
      return `${base}/checkout`;
    case 'confirmation':
      return `${base}/confirmation`;
    case 'account':
      return `${base}/account`;
    case 'cms':
      return `${base}/pages/${encodeURIComponent(page.slug)}`;
  }
}

function parseStorefrontSubPage(storeSlug: string, pathname: string, search: string): StorefrontSubPage {
  const prefix = `/s/${encodeURIComponent(storeSlug)}`;
  const clean = pathname.replace(/\/+$/, '');
  if (!clean.startsWith(prefix)) return { kind: 'home' };
  const rest = clean.slice(prefix.length).replace(/^\/+/, '');
  if (!rest) return { kind: 'home' };
  if (rest === 'catalog') {
    const cat = new URLSearchParams(search).get('category') || undefined;
    return { kind: 'catalog', categoryId: cat };
  }
  if (rest.startsWith('products/')) {
    const productId = decodeURIComponent(rest.slice('products/'.length));
    if (productId) return { kind: 'product', productId };
  }
  if (rest === 'checkout') return { kind: 'checkout' };
  if (rest === 'account') return { kind: 'account' };
  if (rest.startsWith('pages/')) {
    const cmsSlug = decodeURIComponent(rest.slice('pages/'.length));
    if (cmsSlug) return { kind: 'cms', slug: cmsSlug };
  }
  if (rest && !['confirmation'].includes(rest)) {
    return { kind: 'cms', slug: decodeURIComponent(rest) };
  }
  return { kind: 'home' };
}

export type VisualEditSelection =
  | { kind: 'announcement' }
  | { kind: 'header' }
  | { kind: 'headerLink'; id: string }
  | { kind: 'section'; id: string }
  | { kind: 'footer' }
  | { kind: 'footerLink'; id: string };

interface StorefrontEngineProps {
  slug: string;
  previewFromAdmin?: boolean;
  embeddedPreview?: boolean;
  overrideThemeConfig?: ThemeConfig;
  visualEditMode?: boolean;
  selectedElement?: VisualEditSelection | null;
  onSelectElement?: (el: VisualEditSelection) => void;
  onUpdateDraftConfig?: (patch: Partial<ThemeConfig>) => void;
  onUpdateSection?: (sectionId: string, patch: Partial<PageSection>) => void;
  onReorderSections?: (fromIdx: number, toIdx: number) => void;
  onInsertSection?: (atIndex: number, type: PageSection['type']) => void;
  onDuplicateSection?: (sectionId: string) => void;
  onDeleteSection?: (sectionId: string) => void;
  onReorderHeaderLinks?: (fromIdx: number, toIdx: number) => void;
  onReorderFooterLinks?: (fromIdx: number, toIdx: number) => void;
  previewSubPage?: 'home' | 'catalog' | 'product' | 'account';
  previewViewport?: 'desktop' | 'tablet' | 'mobile';
}

export function StorefrontEngine({
  slug,
  previewFromAdmin = false,
  embeddedPreview = false,
  overrideThemeConfig,
  visualEditMode = false,
  selectedElement = null,
  onSelectElement,
  onUpdateDraftConfig,
  onUpdateSection,
  onReorderSections,
  onInsertSection,
  onDuplicateSection,
  onDeleteSection,
  onReorderHeaderLinks,
  onReorderFooterLinks,
  previewSubPage,
  previewViewport = 'desktop',
}: StorefrontEngineProps) {
  const { setView, cartByStore, addToCart, updateCartQty, removeFromCart, clearCart, wishlistIds, toggleWishlist, pushToast, user } =
    useAppStore();

  const [data, setData] = useState<StorefrontPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dragOverSecId, setDragOverSecId] = useState<string | null>(null);
  const [insertMenuAt, setInsertMenuAt] = useState<number | null>(null);
  const [inlineEditSecId, setInlineEditSecId] = useState<string | null>(null);
  const [subPage, setSubPageState] = useState<StorefrontSubPage>(() =>
    embeddedPreview ? { kind: 'home' } : parseStorefrontSubPage(slug, window.location.pathname, window.location.search),
  );
  const setSubPage = (next: StorefrontSubPage) => {
    setSubPageState(next);
    if (!embeddedPreview) {
      const target = subPageToPath(slug, next);
      const current = `${window.location.pathname}${window.location.search}`;
      if (current !== target) {
        window.history.pushState(null, '', target);
      }
    }
  };
  useEffect(() => {
    if (embeddedPreview) return;
    const onPopState = () => {
      setSubPageState(parseStorefrontSubPage(slug, window.location.pathname, window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [slug, embeddedPreview]);
  const [cartOpen, setCartOpen] = useState(false);

  // Localization & currency (persisted across reloads via localStorage)
  const storedCountry = typeof localStorage !== 'undefined' ? localStorage.getItem('storevize_country') : null;
  const storedLocale = typeof localStorage !== 'undefined' ? localStorage.getItem('storevize_locale') : null;
  const storedCurrency = typeof localStorage !== 'undefined' ? localStorage.getItem('storevize_currency') : null;
  const [shipCountry, setShipCountry] = useState(storedCountry ?? 'IN');
  const [locale, setLocale] = useState(storedLocale ?? 'en-US');
  const [currencyCode, setCurrencyCode] = useState(storedCurrency ?? 'USD');
  const [previewThemeOverride, setPreviewThemeOverride] = useState<ThemeId | null>(null);
  const [previewUiLibOverride, setPreviewUiLibOverride] = useState<UiLibraryId | null>(null);

  // Catalog filters & server-side faceted search state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('featured');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [minPriceFilter, setMinPriceFilter] = useState('');
  const [maxPriceFilter, setMaxPriceFilter] = useState('');
  const [selectedFacets, setSelectedFacets] = useState<Record<string, string[]>>({});
  const [compatFilter, setCompatFilter] = useState<{ make: string; model: string; year: string }>({ make: '', model: '', year: '' });
  const [remoteSearchItems, setRemoteSearchItems] = useState<Product[] | null>(null);
  const [remoteFacetCounts, setRemoteFacetCounts] = useState<Record<string, Record<string, number>>>({});
  const [compatOptions, setCompatOptions] = useState<{ makes: string[]; models: string[] }>({ makes: [], models: [] });
  const [customizationNote, setCustomizationNote] = useState('');

  // PDP state
  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(undefined);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string | string[]>>({});
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [pdpQty, setPdpQty] = useState(1);
  const [reviewForm, setReviewForm] = useState({ authorName: '', rating: 5, comment: '' });
  const [submittingReview, setSubmittingReview] = useState(false);

  // Checkout state
  const [checkoutForm, setCheckoutForm] = useState({
    customerName: '',
    customerEmail: '',
    line1: '',
    city: '',
    region: '',
    postalCode: '',
    country: shipCountry,
    shippingMethodId: '',
    paymentProvider: 'cod' as 'phonepe' | 'paytm' | 'razorpay' | 'stripe' | 'paypal' | 'cod' | 'bank_transfer',
    couponCode: '',
    giftCardCode: '',
    notes: '',
  });
  const [quote, setQuote] = useState<CheckoutQuoteResult | null>(null);
  const [placingOrder, setPlacingOrder] = useState(false);

  // PhonePe / Paytm / Razorpay interactive UPI & Wallet payment modal
  const [paymentModal, setPaymentModal] = useState<{
    order: Order;
    session: {
      provider: string;
      mode: 'sandbox' | 'live';
      orderId: string;
      orderNumber: string;
      merchantTransactionId: string;
      amount: number;
      currency: string;
      upiIntentUri?: string;
      checkoutUrl?: string;
      verificationToken: string;
      gatewayLabel: string;
      checksumPreview?: string;
      endpoint?: string;
      amountPaise?: number;
      razorpayOrderId?: string;
      razorpayKeyId?: string;
      stripeSessionId?: string;
      paypalOrderId?: string;
    };
  } | null>(null);
  const [upiId, setUpiId] = useState('');
  const [payMethodChoice, setPayMethodChoice] = useState<'upi' | 'wallet' | 'card'>('upi');
  const [verifyingPayment, setVerifyingPayment] = useState(false);

  // Account & B2B state
  const shopperTokenKey = `storevize_shopper_token_${slug}`;
  const [shopperSignedIn, setShopperSignedIn] = useState<boolean>(() => {
    try {
      return Boolean(window.localStorage.getItem(`storevize_shopper_token_${slug}`));
    } catch {
      return false;
    }
  });
  const [shopperMenuOpen, setShopperMenuOpen] = useState(false);
  const shopperMenuRef = useRef<HTMLDivElement>(null);
  const [accountRequestedTab, setAccountRequestedTab] = useState<ShopperPortalTab | undefined>(undefined);
  const [accountRequestedTabSeq, setAccountRequestedTabSeq] = useState(0);
  const [accountAuthSyncKey, setAccountAuthSyncKey] = useState(0);

  useEffect(() => {
    try {
      setShopperSignedIn(Boolean(window.localStorage.getItem(shopperTokenKey)));
    } catch {
      setShopperSignedIn(false);
    }
  }, [shopperTokenKey]);

  useEffect(() => {
    if (!shopperMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (shopperMenuRef.current && !shopperMenuRef.current.contains(e.target as Node)) {
        setShopperMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [shopperMenuOpen]);

  const [b2bForm, setB2bForm] = useState<{
    companyName: string;
    contactName: string;
    contactEmail: string;
    phoneCountryCode: string;
    phone: string;
    shippingCity: string;
    productId: string;
    quantity: number;
    items: Array<{ productId: string; quantity: number }>;
    notes: string;
  }>({
    companyName: '',
    contactName: '',
    contactEmail: '',
    phoneCountryCode: '+91',
    phone: '',
    shippingCity: '',
    productId: '',
    quantity: 10,
    items: [],
    notes: '',
  });
  const [b2bSubmitting, setB2bSubmitting] = useState(false);
  const [lastQuoteNumber, setLastQuoteNumber] = useState('');
  const [newsletterEmail, setNewsletterEmail] = useState('');

  const loadStorefront = useCallback(
    async (loc?: string) => {
      setLoading(true);
      setError('');
      try {
        const res = await apiRequest<StorefrontPayload>(
          `/storefront/${encodeURIComponent(slug)}${loc ? `?locale=${encodeURIComponent(loc)}` : ''}`,
        );
        setData(res);
        setShipCountry((prev) =>
          res.store.supportedCountries?.includes(prev) ? prev : res.store.country || 'IN',
        );
        setCurrencyCode((prev) =>
          res.currencies.some((c) => c.code === prev) ? prev : res.store.defaultCurrency || 'USD',
        );
        setLocale((prev) =>
          res.store.supportedLocales?.includes(prev) ? prev : res.store.defaultLocale || 'en-US',
        );
        const firstMethod = res.shippingZones[0]?.methods[0]?.id || '';
        const firstPay = (res.paymentGateways[0]?.provider || 'cod') as typeof checkoutForm.paymentProvider;
        setCheckoutForm((f) => ({
          ...f,
          country: res.store.country || shipCountry,
          shippingMethodId: f.shippingMethodId || firstMethod,
          paymentProvider: res.paymentGateways.some((g) => g.provider === f.paymentProvider) ? f.paymentProvider : firstPay,
        }));
        if (res.products[0]) {
          setB2bForm((b) => ({ ...b, productId: b.productId || res.products[0].id }));
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load storefront.');
      } finally {
        setLoading(false);
      }
    },
    [slug],
  );

  useEffect(() => {
    setPreviewThemeOverride(null);
    setPreviewUiLibOverride(null);
    setSubPage({ kind: 'home' });
    setSelectedCategory('all');
    setSearchQuery('');
    setQuote(null);
    setActiveImageIdx(0);
  }, [slug]);

  useEffect(() => {
    if (!embeddedPreview || !previewSubPage) return;
    if (previewSubPage === 'home') setSubPageState({ kind: 'home' });
    else if (previewSubPage === 'catalog') setSubPageState({ kind: 'catalog' });
    else if (previewSubPage === 'account') setSubPageState({ kind: 'account' });
    else if (previewSubPage === 'product') {
      const firstId = data?.products[0]?.id || 'prod_1';
      setSubPageState({ kind: 'product', productId: firstId });
    }
  }, [embeddedPreview, previewSubPage, data?.products]);

  useEffect(() => {
    void loadStorefront(locale);
  }, [loadStorefront, locale]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('checkoutReturn') === '1' && params.get('orderId')) {
      const orderId = params.get('orderId')!;
      const sessionId = params.get('session_id') || undefined;
      const paypalToken = params.get('token') || undefined;
      const txnId = params.get('txnId') || sessionId || paypalToken || orderId;
      void apiRequest<{ order: Order; verified: boolean }>(`/storefront/${encodeURIComponent(slug)}/payments/verify`, {
        method: 'POST',
        body: JSON.stringify({
          orderId,
          transactionId: txnId,
          stripeSessionId: sessionId,
          paypalOrderId: paypalToken,
        }),
      })
        .then((res) => {
          clearCart(slug);
          setSubPage({ kind: 'confirmation', order: res.order });
          pushToast('success', `Payment verified! Order ${res.order.orderNumber} confirmed.`);
          const url = new URL(window.location.href);
          url.searchParams.delete('checkoutReturn');
          url.searchParams.delete('orderId');
          url.searchParams.delete('provider');
          url.searchParams.delete('session_id');
          url.searchParams.delete('token');
          url.searchParams.delete('PayerID');
          url.searchParams.delete('txnId');
          window.history.replaceState({}, '', url.toString());
        })
        .catch((err) => {
          pushToast('error', err instanceof Error ? err.message : 'Payment return verification failed.');
        });
    }
  }, [slug, clearCart, pushToast]);

  const cartItems = cartByStore[slug] ?? [];
  const cartCount = useMemo(() => cartItems.reduce((s, it) => s + it.quantity, 0), [cartItems]);

  const activeCurrency = useMemo(() => {
    return (
      data?.currencies.find((c) => c.code === currencyCode) ?? {
        code: 'USD',
        symbol: '$',
        name: 'US Dollar',
        rateFromBase: 1,
        updatedAt: '',
        source: 'manual' as const,
      }
    );
  }, [data, currencyCode]);

  const relativeExchangeRate = useMemo(() => {
    if (!data) return 1;
    return computeRelativeExchangeRate(data.store?.defaultCurrency || 'USD', activeCurrency.code, data.currencies || []);
  }, [data, activeCurrency.code]);

  const formatMoney = useCallback(
    (baseAmount: number) => {
      const converted = baseAmount * relativeExchangeRate;
      return formatCurrencyMoney(converted, activeCurrency.code, activeCurrency.code === 'INR' ? 'en-IN' : undefined);
    },
    [activeCurrency.code, relativeExchangeRate],
  );

  const formatOrderAmount = useCallback((alreadyConvertedAmount: number, code: string) => {
    return formatCurrencyMoney(alreadyConvertedAmount, code, code === 'INR' ? 'en-IN' : undefined);
  }, []);

  // Live checkout quote whenever checkout is active or coupon/shipping/cart changes
  useEffect(() => {
    if (subPage.kind !== 'checkout' || cartItems.length === 0) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiRequest<{ quote: CheckoutQuoteResult }>(`/storefront/${encodeURIComponent(slug)}/quote`, {
          method: 'POST',
          body: JSON.stringify({
            items: cartItems.map((c) => ({
              productId: c.productId,
              variantId: c.variantId,
              quantity: c.quantity,
              selectedOptions: c.selectedOptions,
            })),
            country: checkoutForm.country,
            region: checkoutForm.region,
            shippingMethodId: checkoutForm.shippingMethodId || undefined,
            couponCode: checkoutForm.couponCode || undefined,
            giftCardCode: checkoutForm.giftCardCode || undefined,
            currencyCode,
          }),
        });
        if (!cancelled) setQuote(res.quote);
      } catch {
        // ignore transient quote error
      }
    }, 140);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    subPage.kind,
    cartItems,
    checkoutForm.country,
    checkoutForm.region,
    checkoutForm.shippingMethodId,
    checkoutForm.couponCode,
    checkoutForm.giftCardCode,
    currencyCode,
    slug,
  ]);

  const effectiveThemeConfig = overrideThemeConfig ?? data?.themeConfig;
  const effectiveThemeId: ThemeId = previewThemeOverride ?? effectiveThemeConfig?.themeId ?? 'minimal-luxury';
  const effectiveUiLibrary: UiLibraryId = previewUiLibOverride ?? effectiveThemeConfig?.uiLibrary ?? 'native';
  const baseTheme = THEME_DEFINITIONS[effectiveThemeId] ?? THEME_DEFINITIONS['minimal-luxury'];
  const fontMap: Record<string, string> = {
    display: 'font-display',
    sans: 'font-sans',
    serif: 'font-serif',
    mono: 'font-mono-tabular',
  };
  const cardStyleToVariant: Record<ThemeConfig['cardStyle'], typeof baseTheme.cardVariant> = {
    gallery: 'minimal-borderless',
    bordered: 'retail',
    editorial: 'editorial',
    technical: 'spec-sheet',
  };
  const resolvedCardVariant = (!previewThemeOverride && effectiveThemeConfig?.cardVariantOverride
    ? effectiveThemeConfig.cardVariantOverride
    : !previewThemeOverride &&
        effectiveThemeConfig?.cardStyle &&
        effectiveThemeConfig.cardStyle !== baseTheme.cardStyle
      ? cardStyleToVariant[effectiveThemeConfig.cardStyle]
      : baseTheme.cardVariant) as typeof baseTheme.cardVariant;
  const theme = {
    ...baseTheme,
    heroLayout: (!previewThemeOverride && effectiveThemeConfig?.heroLayoutOverride
      ? effectiveThemeConfig.heroLayoutOverride
      : baseTheme.heroLayout) as typeof baseTheme.heroLayout,
    cardVariant: resolvedCardVariant,
    headingFont:
      !previewThemeOverride && effectiveThemeConfig?.headingFont
        ? fontMap[effectiveThemeConfig.headingFont] || baseTheme.headingFont
        : baseTheme.headingFont,
    bodyFont:
      !previewThemeOverride && effectiveThemeConfig?.bodyFont
        ? fontMap[effectiveThemeConfig.bodyFont] || baseTheme.bodyFont
        : baseTheme.bodyFont,
  };
  const themeArchitecture = useMemo(() => resolveThemeArchitecture(theme), [theme.industryGroup, theme.heroLayout, theme.cardVariant]);
  const containerMaxClass =
    effectiveThemeConfig?.containerWidth === 'narrow'
      ? 'max-w-5xl'
      : effectiveThemeConfig?.containerWidth === 'wide'
        ? 'max-w-[1440px]'
        : effectiveThemeConfig?.containerWidth === 'full'
          ? 'max-w-full'
          : 'max-w-7xl';
  const resolveGridCols = (sectionCols?: 2 | 3 | 4) => {
    const cols = sectionCols ?? (!previewThemeOverride ? effectiveThemeConfig?.gridColumns : undefined);
    const gapClass = theme.gridCols.match(/\bgap-\S+/)?.[0] || 'gap-6';
    if (embeddedPreview) {
      if (previewViewport === 'mobile') return `grid-cols-1 ${gapClass}`;
      if (previewViewport === 'tablet') return `grid-cols-2 ${gapClass}`;
      if (cols === 2) return `grid-cols-2 ${gapClass}`;
      if (cols === 3) return `grid-cols-3 ${gapClass}`;
      if (cols === 4) return `grid-cols-4 ${gapClass}`;
      // In embedded desktop preview, promote lg:grid-cols-N so desktop columns show accurately in split view
      if (theme.gridCols.includes('lg:grid-cols-4') || theme.gridCols.includes('grid-cols-4')) return `grid-cols-4 ${gapClass}`;
      if (theme.gridCols.includes('lg:grid-cols-3') || theme.gridCols.includes('grid-cols-3')) return `grid-cols-3 ${gapClass}`;
      if (theme.gridCols.includes('lg:grid-cols-2') || theme.gridCols.includes('md:grid-cols-2') || theme.gridCols.includes('sm:grid-cols-2')) return `grid-cols-2 ${gapClass}`;
      return theme.gridCols;
    }
    if (!cols) return theme.gridCols;
    if (cols === 2) return `grid-cols-1 sm:grid-cols-2 ${gapClass}`;
    if (cols === 3) return `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 ${gapClass}`;
    return `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 ${gapClass}`;
  };
  const btnRadius = radiusClass(previewThemeOverride ? theme.buttonRadius : effectiveThemeConfig?.buttonRadius ?? theme.buttonRadius);
  const activeHeaderStyle = previewThemeOverride ? theme.headerStyle : effectiveThemeConfig?.headerStyle ?? theme.headerStyle;
  const strings = LOCALE_STRINGS[locale] ?? LOCALE_STRINGS['en-US'];

  useEffect(() => {
    if (!data || embeddedPreview) return;
    const qs = new URLSearchParams();
    if (searchQuery.trim()) qs.set('q', searchQuery.trim());
    if (selectedCategory !== 'all') qs.set('categoryId', selectedCategory);
    if (inStockOnly) qs.set('inStock', 'true');
    if (minPriceFilter.trim()) qs.set('minPrice', String(Number(minPriceFilter) / (relativeExchangeRate || 1)));
    if (maxPriceFilter.trim()) qs.set('maxPrice', String(Number(maxPriceFilter) / (relativeExchangeRate || 1)));
    if (sortBy) qs.set('sort', sortBy);
    if (Object.values(selectedFacets).some((v) => v.length > 0)) qs.set('facets', JSON.stringify(selectedFacets));
    if (compatFilter.make) qs.set('compatMake', compatFilter.make);
    if (compatFilter.model) qs.set('compatModel', compatFilter.model);
    if (compatFilter.year) qs.set('compatYear', compatFilter.year);
    qs.set('locale', locale);

    let cancelled = false;
    apiRequest<{
      items: Product[];
      facetCounts: Record<string, Record<string, number>>;
      compatibilityOptions: { makes: string[]; models: string[] };
    }>(`/storefront/${encodeURIComponent(slug)}/catalog/search?${qs.toString()}`)
      .then((res) => {
        if (cancelled) return;
        setRemoteSearchItems(res.items);
        setRemoteFacetCounts(res.facetCounts || {});
        setCompatOptions(res.compatibilityOptions || { makes: [], models: [] });
      })
      .catch(() => {
        if (!cancelled) setRemoteSearchItems(null);
      });
    return () => {
      cancelled = true;
    };
  }, [
    data,
    slug,
    embeddedPreview,
    searchQuery,
    selectedCategory,
    inStockOnly,
    minPriceFilter,
    maxPriceFilter,
    sortBy,
    selectedFacets,
    compatFilter,
    locale,
    relativeExchangeRate,
  ]);

  const filteredProducts = useMemo(() => {
    if (!data) return [];
    if (remoteSearchItems && !embeddedPreview) return remoteSearchItems;
    let list = [...data.products];
    if (selectedCategory !== 'all') {
      list = list.filter((p) => p.categoryId === selectedCategory);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          Object.values(p.attributes ?? {}).some((v) => v.toLowerCase().includes(q)) ||
          p.tags.some((t) => t.toLowerCase().includes(q)),
      );
    }
    if (inStockOnly) {
      list = list.filter((p) => p.stock - p.reservedStock > 0);
    }
    const minVal = minPriceFilter.trim() ? Number(minPriceFilter) : undefined;
    const maxVal = maxPriceFilter.trim() ? Number(maxPriceFilter) : undefined;
    if (minVal !== undefined && Number.isFinite(minVal)) {
      list = list.filter((p) => p.price * relativeExchangeRate >= minVal);
    }
    if (maxVal !== undefined && Number.isFinite(maxVal)) {
      list = list.filter((p) => p.price * relativeExchangeRate <= maxVal);
    }
    for (const [k, vals] of Object.entries(selectedFacets)) {
      if (!vals.length) continue;
      list = list.filter((p) => {
        const raw = (p.attributes?.[k] ?? p.customFields?.[k] ?? '').toLowerCase();
        return vals.some((w) => raw.split(',').map((s) => s.trim()).includes(w.toLowerCase()) || raw === w.toLowerCase());
      });
    }
    if (compatFilter.make || compatFilter.model || compatFilter.year) {
      const mk = compatFilter.make.toLowerCase();
      const md = compatFilter.model.toLowerCase();
      const yr = compatFilter.year ? Number(compatFilter.year) : undefined;
      list = list.filter((p) => {
        const amk = (p.attributes?.make || '').toLowerCase();
        if (amk === 'universal') return true;
        if (p.compatibility?.length) {
          return p.compatibility.some(
            (c) =>
              (!mk || c.make.toLowerCase() === mk || c.make.toLowerCase() === 'universal') &&
              (!md || c.model.toLowerCase().includes(md)) &&
              (!yr || ((c.yearFrom === undefined || yr >= c.yearFrom) && (c.yearTo === undefined || yr <= c.yearTo))),
          );
        }
        return (!mk || amk === mk) && (!md || (p.attributes?.model || '').toLowerCase().includes(md));
      });
    }
    if (sortBy === 'price-asc') list.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price-desc') list.sort((a, b) => b.price - a.price);
    else if (sortBy === 'rating') list.sort((a, b) => b.rating - a.rating);
    else if (sortBy === 'newest') list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    else list.sort((a, b) => Number(b.featured) - Number(a.featured));
    return list;
  }, [data, remoteSearchItems, embeddedPreview, selectedCategory, searchQuery, sortBy, inStockOnly, minPriceFilter, maxPriceFilter, selectedFacets, compatFilter, relativeExchangeRate]);

  const openProduct = (product: Product) => {
    setSelectedVariantId(product.variants[0]?.id);
    const defaults: Record<string, string | string[]> = {};
    for (const opt of product.productOptions || []) {
      if ((opt.type === 'dropdown' || opt.type === 'radio' || opt.type === 'swatch') && opt.choices?.[0]) {
        defaults[opt.id] = opt.choices[0].label;
      } else if (opt.type === 'checkbox') {
        defaults[opt.id] = [];
      } else {
        defaults[opt.id] = '';
      }
    }
    setSelectedOptions(defaults);
    setActiveImageIdx(0);
    setPdpQty(1);
    setSubPage({ kind: 'product', productId: product.id });
    if (!embeddedPreview) window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const quickAdd = (
    product: Product,
    variantId?: string,
    qty = 1,
    opts?: Record<string, string | string[]>,
  ) => {
    const variant = variantId ? product.variants.find((v) => v.id === variantId) : product.variants[0];
    if (opts && product.productOptions?.length) {
      for (const o of product.productOptions) {
        if (!o.required) continue;
        const val = opts[o.id];
        const empty = Array.isArray(val) ? val.length === 0 : !String(val || '').trim();
        if (empty) {
          pushToast('error', `Please select "${o.name}" before adding to bag.`);
          return;
        }
      }
    }
    const { delta, summary } = summarizeProductOptions(product, opts);
    const basePrice = variant?.price ?? product.price;
    const optionKey = summary.length > 0 ? summary.join('|') : undefined;
    const titleParts = [product.title];
    if (variant) titleParts.push(variant.title);
    if (summary.length > 0) titleParts.push(`(${summary.join(', ')})`);

    addToCart(
      slug,
      {
        productId: product.id,
        variantId: variant?.id,
        optionKey,
        selectedOptions: opts,
        title: titleParts.join(' — '),
        sku: variant?.sku || product.sku,
        price: basePrice + delta,
        image: product.images[0],
      },
      qty,
    );
    pushToast('success', `Added "${product.title}" to your bag.`);
    if (!embeddedPreview) setCartOpen(true);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0 || placingOrder) return;
    setPlacingOrder(true);
    const idempotencyKey =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? `chk_${crypto.randomUUID()}`
        : `chk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    try {
      const res = await apiRequest<{ order: Order }>(`/storefront/${encodeURIComponent(slug)}/checkout`, {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          items: cartItems.map((c) => ({
            productId: c.productId,
            variantId: c.variantId,
            quantity: c.quantity,
            selectedOptions: c.selectedOptions,
          })),
          customerName: checkoutForm.customerName,
          customerEmail: checkoutForm.customerEmail,
          shippingAddress: {
            line1: checkoutForm.line1,
            city: checkoutForm.city,
            region: checkoutForm.region,
            postalCode: checkoutForm.postalCode,
            country: checkoutForm.country,
          },
          shippingMethodId: checkoutForm.shippingMethodId || undefined,
          paymentProvider: checkoutForm.paymentProvider,
          couponCode: checkoutForm.couponCode || undefined,
          giftCardCode: checkoutForm.giftCardCode || undefined,
          currencyCode,
          notes: checkoutForm.notes || undefined,
        }),
      });

      // For online payment providers, initiate server-side gateway session
      if (['phonepe', 'paytm', 'razorpay', 'stripe', 'paypal'].includes(checkoutForm.paymentProvider)) {
        if (res.order.paymentStatus === 'paid') {
          clearCart(slug);
          setSubPage({ kind: 'confirmation', order: res.order });
          pushToast('success', `Order ${res.order.orderNumber} confirmed.`);
          void loadStorefront(locale);
          return;
        }
        const initRes = await apiRequest<{
          session: NonNullable<typeof paymentModal>['session'];
        }>(`/storefront/${encodeURIComponent(slug)}/payments/initiate`, {
          method: 'POST',
          body: JSON.stringify({ orderId: res.order.id }),
        });
        const session = initRes.session;

        if (session.mode === 'live') {
          if (session.provider === 'razorpay' && session.razorpayOrderId && session.razorpayKeyId) {
            await new Promise<void>((resolve, reject) => {
              const win = window as unknown as {
                Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
              };
              const launch = () => {
                if (!win.Razorpay) {
                  reject(new Error('Razorpay Checkout SDK failed to load.'));
                  return;
                }
                const rzp = new win.Razorpay({
                  key: session.razorpayKeyId,
                  amount: session.amountPaise,
                  currency: session.currency,
                  name: data?.store.name || slug,
                  description: `Order ${res.order.orderNumber}`,
                  order_id: session.razorpayOrderId,
                  prefill: { name: checkoutForm.customerName, email: checkoutForm.customerEmail },
                  handler: (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
                    void apiRequest<{ order: Order; verified: boolean }>(
                      `/storefront/${encodeURIComponent(slug)}/payments/verify`,
                      {
                        method: 'POST',
                        body: JSON.stringify({
                          orderId: res.order.id,
                          transactionId: resp.razorpay_payment_id,
                          razorpayOrderId: resp.razorpay_order_id,
                          razorpayPaymentId: resp.razorpay_payment_id,
                          razorpaySignature: resp.razorpay_signature,
                        }),
                      },
                    )
                      .then((vRes) => {
                        clearCart(slug);
                        setSubPage({ kind: 'confirmation', order: vRes.order });
                        pushToast('success', `Payment verified! Order ${vRes.order.orderNumber} confirmed.`);
                        void loadStorefront(locale);
                        resolve();
                      })
                      .catch(reject);
                  },
                });
                rzp.open();
              };
              if (win.Razorpay) {
                launch();
              } else {
                const script = document.createElement('script');
                script.src = 'https://checkout.razorpay.com/v1/checkout.js';
                script.onload = launch;
                script.onerror = () => reject(new Error('Failed to load Razorpay Checkout script.'));
                document.head.appendChild(script);
              }
            });
            return;
          }
          if (session.checkoutUrl) {
            window.location.assign(session.checkoutUrl);
            return;
          }
        }

        setUpiId(checkoutForm.paymentProvider === 'paytm' ? 'customer@paytm' : 'customer@ybl');
        setPayMethodChoice(checkoutForm.paymentProvider === 'paytm' ? 'wallet' : 'upi');
        setPaymentModal({ order: res.order, session });
        return;
      }

      clearCart(slug);
      setSubPage({ kind: 'confirmation', order: res.order });
      pushToast('success', `Order ${res.order.orderNumber} confirmed.`);
      void loadStorefront(locale);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Checkout could not be completed.');
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleConfirmGatewayPayment = async () => {
    if (!paymentModal) return;
    setVerifyingPayment(true);
    try {
      const verifyRes = await apiRequest<{ order: Order; verified: boolean }>(
        `/storefront/${encodeURIComponent(slug)}/payments/verify`,
        {
          method: 'POST',
          body: JSON.stringify({
            orderId: paymentModal.order.id,
            transactionId: paymentModal.session.merchantTransactionId,
            verificationToken: paymentModal.session.verificationToken,
            upiId: payMethodChoice === 'upi' ? upiId : undefined,
            methodLabel:
              payMethodChoice === 'wallet'
                ? `${paymentModal.session.gatewayLabel} Wallet`
                : payMethodChoice === 'card'
                  ? `${paymentModal.session.gatewayLabel} Card`
                  : `${paymentModal.session.gatewayLabel} UPI`,
          }),
        },
      );
      setPaymentModal(null);
      clearCart(slug);
      setSubPage({ kind: 'confirmation', order: verifyRes.order });
      pushToast('success', `Payment verified (${paymentModal.session.merchantTransactionId}). Order ${verifyRes.order.orderNumber} confirmed!`);
      void loadStorefront(locale);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Payment verification failed.');
    } finally {
      setVerifyingPayment(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent, productId: string) => {
    e.preventDefault();
    setSubmittingReview(true);
    try {
      await apiRequest(`/storefront/${encodeURIComponent(slug)}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ productId, ...reviewForm }),
      });
      setReviewForm({ authorName: '', rating: 5, comment: '' });
      pushToast('success', 'Review published.');
      await loadStorefront(locale);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to publish review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleB2bSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveItems =
      b2bForm.items.length > 0
        ? b2bForm.items
        : b2bForm.productId
          ? [{ productId: b2bForm.productId, quantity: b2bForm.quantity }]
          : products[0]
            ? [{ productId: products[0].id, quantity: b2bForm.quantity }]
            : [];
    if (effectiveItems.length === 0) {
      pushToast('error', 'Please select at least one product for your wholesale quote.');
      return;
    }
    setB2bSubmitting(true);
    try {
      const res = await apiRequest<{ quote: { quoteNumber: string } }>(`/storefront/${encodeURIComponent(slug)}/b2b-quote`, {
        method: 'POST',
        body: JSON.stringify({
          companyName: b2bForm.companyName,
          contactName: b2bForm.contactName,
          contactEmail: b2bForm.contactEmail,
          phoneCountryCode: b2bForm.phoneCountryCode,
          phone: b2bForm.phone,
          shippingCity: b2bForm.shippingCity,
          items: effectiveItems,
          notes: b2bForm.notes,
        }),
      });
      setLastQuoteNumber(res.quote.quoteNumber);
      pushToast('success', `Wholesale quote ${res.quote.quoteNumber} sent to merchant.`);
      setB2bForm((b) => ({
        ...b,
        companyName: '',
        contactName: '',
        contactEmail: '',
        phone: '',
        shippingCity: '',
        items: [],
        notes: '',
      }));
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Quote request failed.');
    } finally {
      setB2bSubmitting(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F9] dark:bg-slate-950 text-[#5C6B7A] dark:text-slate-300 text-sm">
        Loading storefront…
      </div>
    );
  }

  if (error || !data || !effectiveThemeConfig) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F4F6F9] dark:bg-slate-950 text-[#1C2532] dark:text-slate-100 p-8 gap-4">
        <p className="text-base font-medium">{error || 'Storefront unavailable.'}</p>
        <button
          type="button"
          onClick={() => setView({ name: 'landing' })}
          className="px-4 py-2 bg-[#1875F0] hover:bg-[#1261C9] text-white text-sm font-semibold rounded-md"
        >
          Return to StoreVize
        </button>
      </div>
    );
  }

  const { store, categories, products, reviews, cmsPages, shippingZones, paymentGateways, currencies, industryConfig } = data;
  const primaryColor = previewThemeOverride ? theme.primaryHex : effectiveThemeConfig.primaryColor || theme.primaryHex;
  const accentColor = previewThemeOverride ? theme.accentHex : effectiveThemeConfig.accentColor || theme.accentHex;
  const primaryFg = getContrastTextColor(primaryColor);
  const accentFg = getContrastTextColor(accentColor);
  const shippingMethods = shippingZones.flatMap((z) => z.methods);

  // ==================== DISTINCT PRODUCT CARD RENDERER PER CARD VARIANT (12 VARIANTS / 81 THEMES) ====================
  const renderProductCard = (product: Product, index: number) => {
    const isSaved = wishlistIds.includes(product.id);
    const outOfStock = product.type === 'physical' && product.stock <= 0;
    const attrs = Object.entries(product.attributes || {}).slice(0, 4);
    const savingsPct =
      product.compareAtPrice && product.compareAtPrice > product.price
        ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
        : 0;

    // 1. SPEC-SHEET (Electronics, Gaming, Auto, SaaS, Hardware)
    if (theme.cardVariant === 'spec-sheet') {
      return (
        <article
          key={product.id}
          className={`group ${theme.surfaceBg} border ${theme.borderClass} hover:border-current/40 transition-colors flex flex-col overflow-hidden`}
        >
          <div className={`px-4 py-2.5 border-b ${theme.borderClass} flex items-center justify-between text-[11px] font-mono-tabular ${theme.textMuted}`}>
            <span>{product.sku}</span>
            <span className={outOfStock ? 'text-rose-400' : 'text-emerald-400'}>
              {outOfStock ? 'OUT_OF_STOCK' : `IN_STOCK · ${product.stock}`}
            </span>
          </div>
          <button
            type="button"
            data-sf-card-media=""
            aria-label={`View ${product.title}`}
            onClick={() => openProduct(product)}
            className="relative aspect-[16/10] w-full bg-black/20 overflow-hidden text-left"
          >
            <SafeImage src={product.images[0]} alt={product.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
          </button>
          <div className="p-4 flex-1 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <button type="button" onClick={() => openProduct(product)} className={`text-left ${theme.headingFont} text-base font-semibold ${theme.textPrimary} hover:opacity-80 transition-colors`}>
                {product.title}
              </button>
              <button type="button" aria-label="Save to wishlist" onClick={() => toggleWishlist(product.id)} className={`${theme.textMuted} hover:opacity-100 shrink-0`}>
                <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
              </button>
            </div>
            {attrs.length > 0 && (
              <dl className={`grid grid-cols-2 gap-x-3 gap-y-1.5 py-2.5 border-y ${theme.borderClass} text-[11px]`}>
                {attrs.map(([k, v]) => (
                  <div key={k}>
                    <dt className={`${theme.textMuted} uppercase tracking-wider`}>{k}</dt>
                    <dd className={`${theme.textPrimary} font-mono-tabular truncate`}>{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="mt-auto pt-1 flex items-center justify-between gap-2">
              <div>
                <p className={`font-mono-tabular text-lg font-semibold ${theme.textPrimary}`}>{formatMoney(product.price)}</p>
                <p className={`text-[11px] ${theme.textMuted} font-mono-tabular`}>★ {Number(product.rating ?? 0).toFixed(1)} ({product.reviewCount ?? 0})</p>
              </div>
              <button
                type="button"
                disabled={outOfStock}
                onClick={() => quickAdd(product)}
                style={{ backgroundColor: accentColor, color: accentFg }}
                className={`px-3.5 py-2 text-xs font-semibold disabled:opacity-40 hover:opacity-90 transition ${btnRadius}`}
              >
                {outOfStock ? strings.outOfStock : strings.addToBag}
              </button>
            </div>
          </div>
        </article>
      );
    }

    // 2. LUXURY-DARK (Horology, Fragrance Noir, Fine Jewelry, Vinyl)
    if (theme.cardVariant === 'luxury-dark') {
      return (
        <article key={product.id} className={`group ${theme.surfaceBg} border ${theme.borderClass} flex flex-col overflow-hidden`}>
          <div data-sf-card-media="" className="relative aspect-[4/5] overflow-hidden bg-black/30">
            <button type="button" aria-label={`View ${product.title}`} onClick={() => openProduct(product)} className="w-full h-full block">
              <SafeImage src={product.images[0]} alt={product.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" />
            </button>
            <button type="button" data-sf-icon-btn="" aria-label="Wishlist" onClick={() => toggleWishlist(product.id)} className="absolute top-3 right-3 p-2 bg-black/60 text-white">
              <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-amber-400 text-amber-400' : ''}`} />
            </button>
          </div>
          <div className="p-5 text-center flex-1 flex flex-col items-center">
            <p className={`text-[10px] uppercase tracking-[0.24em] ${theme.textMuted}`}>
              {categories.find((c) => c.id === product.categoryId)?.name || 'Atelier'}
            </p>
            <button type="button" onClick={() => openProduct(product)} className={`${theme.headingFont} text-2xl ${theme.textPrimary} mt-1.5 hover:opacity-80`}>
              {product.title}
            </button>
            <p className="font-mono-tabular text-sm mt-2" style={{ color: accentColor }}>
              {formatMoney(product.price)}
            </p>
            <button
              type="button"
              data-sf-btn="outline"
              disabled={outOfStock}
              onClick={() => quickAdd(product)}
              style={{ borderColor: accentColor, color: accentColor }}
              className={`mt-4 w-full py-2 text-[11px] uppercase tracking-[0.2em] border hover:opacity-85 disabled:opacity-40 ${btnRadius}`}
            >
              {outOfStock ? strings.outOfStock : strings.addToBag}
            </button>
          </div>
        </article>
      );
    }

    // 3. COMPACT-B2B (Wholesale B2B, Pharmacy, Bulk Procurement)
    if (theme.cardVariant === 'compact-b2b') {
      return (
        <article key={product.id} className={`group ${theme.surfaceBg} border ${theme.borderClass} rounded-lg p-4 flex flex-col gap-3`}>
          <div className="flex gap-3">
            <button type="button" data-sf-media="" aria-label={`View ${product.title}`} onClick={() => openProduct(product)} className={`w-20 h-20 rounded overflow-hidden shrink-0 border ${theme.borderClass}`}>
              <SafeImage src={product.images[0]} alt={product.title} className="w-full h-full object-cover" />
            </button>
            <div className="min-w-0 flex-1">
              <p className={`text-[11px] font-mono-tabular ${theme.textMuted}`}>{product.sku} · {product.stock} in stock</p>
              <button type="button" onClick={() => openProduct(product)} className={`text-left text-sm font-bold ${theme.textPrimary} hover:underline line-clamp-2 mt-0.5`}>
                {product.title}
              </button>
              <p className={`font-mono-tabular text-base font-bold mt-1 ${theme.textPrimary}`}>{formatMoney(product.price)}</p>
            </div>
          </div>
          {product.volumeTiers.length > 0 && (
            <div className={`text-[11px] font-mono-tabular ${theme.textMuted} pt-2 border-t ${theme.borderClass}`}>
              Bulk: {product.volumeTiers.map((t) => `${t.minQty}+ (-${t.discountPercent}%)`).join(' · ')}
            </div>
          )}
          <div className="mt-auto flex gap-2">
            <button
              type="button"
              disabled={outOfStock}
              onClick={() => quickAdd(product)}
              style={{ backgroundColor: primaryColor, color: primaryFg }}
              className={`flex-1 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-40 ${btnRadius}`}
            >
              {outOfStock ? strings.outOfStock : strings.addToBag}
            </button>
            <button
              type="button"
              onClick={() => openProduct(product)}
              className={`px-3 py-2 text-xs font-semibold border ${theme.borderClass} ${theme.textPrimary} ${btnRadius}`}
            >
              Specs
            </button>
          </div>
        </article>
      );
    }

    // 4. LOOKBOOK (Modern Fashion, Streetwear, Athletic, Eyewear)
    if (theme.cardVariant === 'lookbook') {
      return (
        <article key={product.id} data-sf-product-card="borderless" className="group flex flex-col">
          <div data-sf-card-media="" className={`relative aspect-[3/4] ${theme.surfaceBg} overflow-hidden border ${theme.borderClass}`}>
            <button type="button" aria-label={`View ${product.title}`} onClick={() => openProduct(product)} className="w-full h-full block">
              <SafeImage src={product.images[0]} alt={product.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" />
            </button>
            <button type="button" data-sf-icon-btn="" aria-label="Toggle wishlist" onClick={() => toggleWishlist(product.id)} className="absolute top-3 right-3 p-1.5 bg-white/90 text-zinc-900">
              <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-zinc-900' : ''}`} />
            </button>
            <button
              type="button"
              disabled={outOfStock}
              onClick={() => quickAdd(product)}
              style={{ backgroundColor: primaryColor, color: primaryFg }}
              className="absolute inset-x-0 bottom-0 py-2.5 text-[11px] font-fashion uppercase tracking-[0.18em] opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity disabled:opacity-50"
            >
              {outOfStock ? strings.outOfStock : `+ ${strings.addToBag}`}
            </button>
          </div>
          <div className="pt-3 flex items-baseline justify-between gap-3">
            <div>
              <p className={`text-[10px] uppercase tracking-[0.18em] ${theme.textMuted}`}>
                {product.type} · {product.variants.length > 1 ? `${product.variants.length} options` : product.sku}
              </p>
              <button type="button" onClick={() => openProduct(product)} className={`${theme.headingFont} text-sm uppercase tracking-wide font-semibold ${theme.textPrimary} hover:underline text-left mt-0.5`}>
                {product.title}
              </button>
            </div>
            <p className={`font-mono-tabular text-sm font-medium ${theme.textPrimary} shrink-0`}>{formatMoney(product.price)}</p>
          </div>
        </article>
      );
    }

    // 5. ARTISAN (Jaipur Heritage, Handloom Craft, Boutique Artisan, Bookshop)
    if (theme.cardVariant === 'artisan') {
      const edition = String(index + 1).padStart(2, '0');
      const firstAttr = attrs[0];
      return (
        <article key={product.id} className={`group ${theme.surfaceBg} border ${theme.borderClass} p-4 flex flex-col gap-3.5 transition-colors hover:border-current/40`}>
          <div className={`flex items-center justify-between text-[11px] font-mono-tabular ${theme.textMuted} border-b ${theme.borderClass} pb-2`}>
            <span>EDITION No. {edition}</span>
            <span>{firstAttr ? `${firstAttr[0]}: ${firstAttr[1]}` : product.sku}</span>
          </div>
          <button type="button" data-sf-card-media="" aria-label={`View ${product.title}`} onClick={() => openProduct(product)} className={`aspect-[4/3] w-full overflow-hidden border ${theme.borderClass}`}>
            <SafeImage src={product.images[0]} alt={product.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
          </button>
          <div className="flex-1 flex flex-col">
            <button type="button" onClick={() => openProduct(product)} className={`${theme.headingFont} text-2xl ${theme.textPrimary} text-left leading-tight hover:opacity-75 transition-colors`}>
              {product.title}
            </button>
            <p className={`text-xs ${theme.textMuted} mt-1.5 line-clamp-2 leading-relaxed`}>{product.description}</p>
            <div className={`mt-4 pt-3 border-t ${theme.borderClass} flex items-center justify-between`}>
              <span className={`font-mono-tabular text-base font-medium ${theme.textPrimary}`}>{formatMoney(product.price)}</span>
              <button
                type="button"
                disabled={outOfStock}
                onClick={() => quickAdd(product)}
                style={{ backgroundColor: primaryColor, color: primaryFg }}
                className={`px-3.5 py-1.5 text-xs tracking-wide hover:opacity-90 disabled:opacity-40 ${btnRadius}`}
              >
                {outOfStock ? strings.outOfStock : 'Acquire Piece'}
              </button>
            </div>
          </div>
        </article>
      );
    }

    // 6. RETAIL (General Commerce, Organic Grocer, Pet Boutique, Kids, Outdoor)
    if (theme.cardVariant === 'retail') {
      return (
        <article key={product.id} className={`group ${theme.surfaceBg} border ${theme.borderClass} rounded-xl overflow-hidden flex flex-col hover:shadow-md transition-shadow`}>
          <button type="button" data-sf-card-media="" aria-label={`View ${product.title}`} onClick={() => openProduct(product)} className="relative aspect-[4/3] bg-black/5 overflow-hidden">
            <SafeImage src={product.images[0]} alt={product.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
          </button>
          <div className="p-4 flex-1 flex flex-col">
            <div className={`flex items-center justify-between text-xs ${theme.textMuted}`}>
              <span>{categories.find((c) => c.id === product.categoryId)?.name || 'Catalog'}</span>
              <span className="inline-flex items-center gap-1 font-mono-tabular text-amber-600">
                <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                {Number(product.rating ?? 0).toFixed(1)}
              </span>
            </div>
            <button type="button" onClick={() => openProduct(product)} className={`text-left ${theme.headingFont} text-sm font-semibold ${theme.textPrimary} mt-1 hover:underline`}>
              {product.title}
            </button>
            <div className="mt-2 flex items-baseline gap-2">
              <span className={`font-mono-tabular text-base font-bold ${theme.textPrimary}`}>{formatMoney(product.price)}</span>
              {product.compareAtPrice && product.compareAtPrice > product.price && (
                <>
                  <span className="font-mono-tabular text-xs text-slate-400 line-through">{formatMoney(product.compareAtPrice)}</span>
                  <span className="text-xs font-semibold text-emerald-700">Save {savingsPct}%</span>
                </>
              )}
            </div>
            <p className={`text-[11px] ${theme.textMuted} mt-1`}>
              {outOfStock ? 'Currently sold out' : product.type === 'physical' ? `${product.stock} ready to ship` : `${product.type} delivery`}
            </p>
            <button
              type="button"
              disabled={outOfStock}
              onClick={() => quickAdd(product)}
              style={{ backgroundColor: accentColor, color: accentFg }}
              className={`mt-auto w-full py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-40 ${btnRadius}`}
            >
              {outOfStock ? strings.outOfStock : strings.addToBag}
            </button>
          </div>
        </article>
      );
    }

    // 7. EDITORIAL (Lifestyle Home, Ayurveda, Floral, Specialty Coffee, Patisserie, Clinical Beauty)
    if (theme.cardVariant === 'editorial') {
      return (
        <article key={product.id} className={`group ${theme.surfaceBg} border ${theme.borderClass} rounded-2xl overflow-hidden flex flex-col`}>
          <button type="button" data-sf-card-media="" aria-label={`View ${product.title}`} onClick={() => openProduct(product)} className="aspect-[4/3] w-full overflow-hidden bg-black/5">
            <SafeImage src={product.images[0]} alt={product.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" />
          </button>
          <div className="p-5 flex-1 flex flex-col">
            <p className="text-xs font-medium" style={{ color: accentColor }}>
              {categories.find((c) => c.id === product.categoryId)?.name || 'Curated'} · {product.tags[0] || product.type}
            </p>
            <button type="button" onClick={() => openProduct(product)} className={`${theme.headingFont} text-xl ${theme.textPrimary} text-left mt-1 hover:opacity-75 transition-colors`}>
              {product.title}
            </button>
            <p className={`text-xs ${theme.textMuted} mt-1.5 line-clamp-2 leading-relaxed`}>{product.description}</p>
            <div className="mt-auto pt-4 flex items-center justify-between">
              <span className={`font-mono-tabular text-base font-medium ${theme.textPrimary}`}>{formatMoney(product.price)}</span>
              <button
                type="button"
                disabled={outOfStock}
                onClick={() => quickAdd(product)}
                style={{ backgroundColor: primaryColor, color: primaryFg }}
                className={`px-4 py-2 text-xs font-medium hover:opacity-90 disabled:opacity-40 ${btnRadius}`}
              >
                {outOfStock ? strings.outOfStock : strings.addToBag}
              </button>
            </div>
          </div>
        </article>
      );
    }

    // 8. MINIMAL-BORDERLESS (Japandi, Swiss Atelier, Tea Ceremony, Yoga, K-Beauty, Resort, Carrara)
    if (theme.cardVariant === 'minimal-borderless') {
      return (
        <article key={product.id} data-sf-product-card="borderless" className="group flex flex-col">
          <div data-sf-card-media="" className={`relative ${theme.cardAspect} ${theme.surfaceBg} overflow-hidden`}>
            <button
              type="button"
              aria-label={`View ${product.title}`}
              onClick={() => openProduct(product)}
              className="w-full h-full block"
            >
              <SafeImage
                src={product.images[0]}
                alt={product.title}
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
              />
            </button>
            <button
              type="button"
              data-sf-icon-btn=""
              aria-label={`Save ${product.title} to wishlist`}
              onClick={() => toggleWishlist(product.id)}
              className="absolute top-3 right-3 p-2 bg-white/90 text-slate-900 hover:bg-white transition"
            >
              <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
            </button>
          </div>
          <div className={`pt-3.5 pb-1 border-b ${theme.borderClass} flex items-start justify-between gap-3 flex-1`}>
            <div className="min-w-0">
              <p className={`text-[11px] ${theme.textMuted}`}>
                {categories.find((c) => c.id === product.categoryId)?.name || 'Collection'}
              </p>
              <button
                type="button"
                onClick={() => openProduct(product)}
                className={`text-left ${theme.headingFont} text-lg ${theme.textPrimary} hover:opacity-75 transition-opacity mt-0.5 line-clamp-1`}
              >
                {product.title}
              </button>
            </div>
            <p className={`font-mono-tabular text-sm font-medium ${theme.textPrimary} shrink-0 pt-1`}>
              {formatMoney(product.price)}
            </p>
          </div>
          <div className="pt-2.5 flex items-center justify-between text-xs">
            <span className={`${theme.textMuted} font-mono-tabular`}>
              {outOfStock ? 'Sold out' : `★ ${Number(product.rating ?? 0).toFixed(1)}`}
            </span>
            <button
              type="button"
              disabled={outOfStock}
              onClick={() => quickAdd(product)}
              style={{ color: theme.isDark ? accentColor : primaryColor }}
              className="font-medium hover:underline disabled:opacity-40"
            >
              {outOfStock ? strings.outOfStock : `+ ${strings.addToBag}`}
            </button>
          </div>
        </article>
      );
    }

    // 9. BENTO-TILE (Maison Noir, Lumen Dark, Pulse Wear, Velo Peloton, Nomad Transit)
    if (theme.cardVariant === 'bento-tile') {
      return (
        <article
          key={product.id}
          className={`group ${theme.surfaceBg} border ${theme.borderClass} rounded-xl overflow-hidden flex flex-col`}
        >
          <div data-sf-card-media="" className={`relative ${theme.cardAspect} overflow-hidden bg-black/20`}>
            <button
              type="button"
              aria-label={`View ${product.title}`}
              onClick={() => openProduct(product)}
              className="w-full h-full block text-left"
            >
              <SafeImage
                src={product.images[0]}
                alt={product.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4 pt-12">
                <p className="text-[11px] uppercase tracking-[0.16em] text-white/75">
                  {categories.find((c) => c.id === product.categoryId)?.name || 'Featured'}
                </p>
                <p className={`${theme.headingFont} text-lg font-semibold text-white leading-snug mt-0.5`}>
                  {product.title}
                </p>
              </div>
            </button>
            <button
              type="button"
              data-sf-icon-btn=""
              aria-label={`Save ${product.title} to wishlist`}
              onClick={() => toggleWishlist(product.id)}
              className="absolute top-3 right-3 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 transition"
            >
              <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-amber-400 text-amber-400' : ''}`} />
            </button>
          </div>
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <div>
              <p className={`font-mono-tabular text-base font-semibold ${theme.textPrimary}`}>{formatMoney(product.price)}</p>
              <p className={`text-[11px] ${theme.textMuted}`}>
                {outOfStock ? 'Unavailable' : `${product.stock} in stock`}
              </p>
            </div>
            <button
              type="button"
              disabled={outOfStock}
              onClick={() => quickAdd(product)}
              style={{ backgroundColor: accentColor, color: accentFg }}
              className={`px-4 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-40 transition ${btnRadius}`}
            >
              {outOfStock ? strings.outOfStock : strings.addToBag}
            </button>
          </div>
        </article>
      );
    }

    // 10. HORIZONTAL-LIST (Cloud Kitchen, Industrial MRO, Medical Equipment, Online Academy)
    if (theme.cardVariant === 'horizontal-list') {
      return (
        <article
          key={product.id}
          className={`group ${theme.surfaceBg} border ${theme.borderClass} rounded-lg p-3.5 sm:p-4 flex items-center gap-4 hover:border-current/40 transition-colors`}
        >
          <button
            type="button"
            data-sf-media=""
            aria-label={`View ${product.title}`}
            onClick={() => openProduct(product)}
            className={`w-24 h-24 sm:w-28 sm:h-28 rounded-md overflow-hidden shrink-0 border ${theme.borderClass} bg-black/5`}
          >
            <SafeImage
              src={product.images[0]}
              alt={product.title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
          </button>
          <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
            <div>
              <div className={`flex items-center justify-between gap-2 text-[11px] font-mono-tabular ${theme.textMuted}`}>
                <span className="truncate">{product.sku}</span>
                <span className="shrink-0">★ {Number(product.rating ?? 0).toFixed(1)}</span>
              </div>
              <button
                type="button"
                onClick={() => openProduct(product)}
                className={`text-left ${theme.headingFont} text-base font-semibold ${theme.textPrimary} hover:underline line-clamp-1 mt-0.5`}
              >
                {product.title}
              </button>
              <p className={`text-xs ${theme.textMuted} line-clamp-2 mt-0.5 leading-relaxed`}>{product.description}</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-baseline gap-2">
                <span className={`font-mono-tabular text-base font-bold ${theme.textPrimary}`}>{formatMoney(product.price)}</span>
                {savingsPct > 0 && (
                  <span className="text-[11px] font-semibold" style={{ color: accentColor }}>
                    -{savingsPct}%
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-sf-icon-btn=""
                  aria-label={`Save ${product.title} to wishlist`}
                  onClick={() => toggleWishlist(product.id)}
                  className={`p-2 border ${theme.borderClass} ${theme.textMuted} hover:opacity-100 ${btnRadius}`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                </button>
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => quickAdd(product)}
                  style={{ backgroundColor: accentColor, color: accentFg }}
                  className={`px-3.5 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-40 whitespace-nowrap ${btnRadius}`}
                >
                  {outOfStock ? strings.outOfStock : strings.addToBag}
                </button>
              </div>
            </div>
          </div>
        </article>
      );
    }

    // 11. BRUTALIST-FRAME (Bombay Modern, Indigo Workwear, Sole Archive, Barber & Steel, Eurorack, TypeFoundry)
    if (theme.cardVariant === 'brutalist-frame') {
      const idxLabel = String(index + 1).padStart(2, '0');
      return (
        <article
          key={product.id}
          className={`group ${theme.surfaceBg} border-2 ${theme.borderClass} flex flex-col overflow-hidden`}
        >
          <div className={`px-3.5 py-2 border-b-2 ${theme.borderClass} flex items-center justify-between text-[11px] font-mono-tabular font-semibold ${theme.textPrimary}`}>
            <span>NO. {idxLabel}</span>
            <span className={theme.textMuted}>{product.sku}</span>
          </div>
          <button
            type="button"
            data-sf-card-media=""
            aria-label={`View ${product.title}`}
            onClick={() => openProduct(product)}
            className={`relative ${theme.cardAspect} w-full overflow-hidden border-b-2 ${theme.borderClass} bg-black/10`}
          >
            <SafeImage
              src={product.images[0]}
              alt={product.title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
          </button>
          <div className="p-4 flex-1 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => openProduct(product)}
              className={`text-left ${theme.headingFont} text-base font-bold uppercase tracking-tight ${theme.textPrimary} hover:underline`}
            >
              {product.title}
            </button>
            <div className="mt-auto pt-2 flex items-baseline justify-between gap-2">
              <span className={`font-mono-tabular text-base font-bold ${theme.textPrimary}`}>{formatMoney(product.price)}</span>
              <span className={`text-[11px] font-mono-tabular ${theme.textMuted}`}>
                {outOfStock ? 'SOLD OUT' : `${product.stock} QTY`}
              </span>
            </div>
          </div>
          <button
            type="button"
            disabled={outOfStock}
            onClick={() => quickAdd(product)}
            style={{ backgroundColor: accentColor, color: accentFg }}
            className={`w-full py-2.5 text-xs font-bold uppercase tracking-[0.16em] border-t-2 ${theme.borderClass} hover:opacity-90 disabled:opacity-40`}
          >
            {outOfStock ? strings.outOfStock : strings.addToBag}
          </button>
        </article>
      );
    }

    // 12. GALLERY (Minimal Luxury, Nordic Furniture, Bridal, Lingerie, Modest Couture, Golf Clubhouse)
    return (
      <article key={product.id} data-sf-product-card="borderless" className="group flex flex-col">
        <div data-sf-card-media="" className={`relative aspect-[4/5] ${theme.surfaceBg} overflow-hidden`}>
          <button type="button" aria-label={`View ${product.title}`} onClick={() => openProduct(product)} className="w-full h-full block">
            <SafeImage src={product.images[0]} alt={product.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" />
          </button>
          <button type="button" data-sf-icon-btn="" aria-label="Save item" onClick={() => toggleWishlist(product.id)} className="absolute top-3 right-3 p-2 bg-white/85 text-[#1C1917] hover:bg-white transition">
            <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
          </button>
        </div>
        <div className="pt-4 text-center flex-1 flex flex-col items-center">
          <p className={`text-[11px] uppercase tracking-[0.2em] ${theme.textMuted}`}>
            {categories.find((c) => c.id === product.categoryId)?.name || 'Collection'}
          </p>
          <button type="button" onClick={() => openProduct(product)} className={`${theme.headingFont} text-2xl ${theme.textPrimary} mt-1 hover:opacity-75 transition-colors`}>
            {product.title}
          </button>
          <p className={`font-mono-tabular text-sm ${theme.textMuted} mt-1`}>
            {formatMoney(product.price)}
            {product.compareAtPrice && product.compareAtPrice > product.price && (
              <span className="ml-2 line-through text-xs opacity-60">{formatMoney(product.compareAtPrice)}</span>
            )}
          </p>
          <button
            type="button"
            disabled={outOfStock}
            onClick={() => quickAdd(product)}
            className={`mt-3 text-xs uppercase tracking-[0.18em] ${theme.textPrimary} border-b border-current/40 hover:opacity-75 pb-0.5 transition-colors disabled:opacity-40`}
          >
            {outOfStock ? strings.outOfStock : strings.addToBag}
          </button>
        </div>
      </article>
    );
  };

  // ==================== PAGE BUILDER SECTION RENDERER ====================
  const applyResolvedRoute = (route: ReturnType<typeof resolveStorefrontLink>) => {
    switch (route.kind) {
      case 'home':
        setSubPage({ kind: 'home' });
        break;
      case 'catalog':
        setSelectedCategory(route.categoryId || 'all');
        setSubPage({ kind: 'catalog', categoryId: route.categoryId });
        break;
      case 'product':
        setSubPage({ kind: 'product', productId: route.productId });
        break;
      case 'checkout':
        setSubPage({ kind: 'checkout' });
        break;
      case 'account':
        setSubPage({ kind: 'account' });
        break;
      case 'cms':
        setSubPage({ kind: 'cms', slug: route.slug });
        break;
      case 'anchor':
        (document.querySelector(`[data-section-id="${route.sectionId}"]`) || document.getElementById(route.sectionId))?.scrollIntoView({ behavior: 'smooth' });
        break;
      case 'external':
        window.open(route.url, '_blank', 'noopener,noreferrer');
        break;
    }
  };

  const navigateSectionCta = (target?: string, linkRef?: LinkTargetRef) => {
    if (embeddedPreview && visualEditMode) return;
    const route = resolveStorefrontLink(target, linkRef, { cmsPages, categories, products });
    applyResolvedRoute(route);
  };

  const renderSectionBadge = (section: PageSection) =>
    section.badgeText ? (
      <span
        className={`inline-block px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] border mb-2 ${btnRadius}`}
        style={{ borderColor: section.textColor || accentColor, color: section.textColor || accentColor }}
      >
        {section.badgeText}
      </span>
    ) : null;

  const renderSectionBody = (section: PageSection, extraCls = '') =>
    section.body ? (
      <p
        className={`text-sm ${section.textColor ? '' : theme.textMuted} leading-relaxed whitespace-pre-line ${extraCls}`}
        style={section.textColor ? { color: section.textColor, opacity: 0.85 } : undefined}
      >
        {section.body}
      </p>
    ) : null;

  const renderPageSection = (section: PageSection) => {
    if (!section.visible && !Boolean(embeddedPreview && visualEditMode)) return null;

    const align = section.alignment;
    const paraAlignCls = align === 'center' ? 'mx-auto text-center' : align === 'right' ? 'ml-auto text-right' : '';
    const flexAlignCls = align === 'center' ? 'justify-center' : align === 'right' ? 'justify-end' : '';
    const btnAlignCls = align === 'center' ? 'mx-auto' : align === 'right' ? 'ml-auto' : '';
    const imgFirstCls = section.imagePosition === 'left' ? 'lg:order-first' : section.imagePosition === 'right' ? 'lg:order-last' : '';
    const copyOrderCls = section.imagePosition === 'right' ? 'lg:order-first' : section.imagePosition === 'left' ? 'lg:order-last' : '';
    const hasCustomBg = Boolean(section.backgroundColor);
    const hasCustomText = Boolean(section.textColor);
    const secTextStyle = hasCustomText ? { color: section.textColor } : undefined;
    const secMutedStyle = hasCustomText ? { color: section.textColor, opacity: 0.78 } : undefined;
    const secBgStyle = hasCustomBg ? { backgroundColor: section.backgroundColor } : undefined;
    const secRootStyle = hasCustomBg || hasCustomText ? { ...secBgStyle, ...secTextStyle } : undefined;

    if (section.type === 'hero') {
      // 1. FASHION-SPLIT (Token-accurate split editorial hero)
      if (theme.heroLayout === 'fashion-split') {
        return (
          <section key={section.id} style={secRootStyle} className={`grid grid-cols-1 lg:grid-cols-12 border-b ${theme.borderClass}`}>
            <div className={`lg:col-span-7 aspect-[16/10] lg:aspect-auto lg:min-h-[520px] ${theme.surfaceBg} overflow-hidden ${imgFirstCls}`}>
              <SafeImage
                src={section.imageUrl || products[0]?.images[0]}
                alt={section.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className={`lg:col-span-5 p-8 lg:p-14 flex flex-col justify-between ${hasCustomBg ? '' : theme.pageBg} ${copyOrderCls}`}>
              <p className={`text-[11px] font-fashion uppercase tracking-[0.22em] ${hasCustomText ? '' : theme.textMuted}`} style={secMutedStyle}>
                {section.badgeText || `${store.name} · Seasonal Lookbook`}
              </p>
              <div className="my-8">
                <h1 className={`${theme.headingFont} text-4xl lg:text-6xl font-bold uppercase tracking-tight ${hasCustomText ? '' : theme.textPrimary} leading-[0.98]`} style={secTextStyle}>
                  {section.title}
                </h1>
                {section.subtitle && (
                  <p className={`mt-5 text-sm ${hasCustomText ? '' : theme.textMuted} leading-relaxed max-w-md ${paraAlignCls}`} style={secMutedStyle}>{section.subtitle}</p>
                )}
                {renderSectionBody(section, `mt-3 max-w-md ${paraAlignCls}`)}
              </div>
              <div className={`flex flex-wrap gap-3 ${flexAlignCls}`}>
                <button
                  type="button"
                  onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                  style={{ backgroundColor: primaryColor, color: primaryFg }}
                  className={`w-fit ${btnAlignCls} px-7 py-3.5 text-xs font-fashion uppercase tracking-[0.2em] inline-flex items-center gap-3 hover:opacity-90 ${btnRadius}`}
                >
                  {section.ctaLabel || 'Explore Lookbook'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                {section.secondaryCtaLabel && (
                  <button
                    type="button"
                    onClick={() => navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)}
                    style={secTextStyle}
                    className={`px-6 py-3.5 text-xs font-fashion uppercase tracking-[0.2em] border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} hover:opacity-80 ${btnRadius}`}
                  >
                    {section.secondaryCtaLabel}
                  </button>
                )}
              </div>
            </div>
          </section>
        );
      }

      // 2. TECH-SPEC (Token-accurate light or dark precision hardware hero)
      if (theme.heroLayout === 'tech-spec') {
        const flagship = products[0];
        return (
          <section key={section.id} style={secRootStyle} className={`border-b ${theme.borderClass} ${hasCustomBg ? '' : theme.pageBg}`}>
            <div className={`${containerMaxClass} mx-auto px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center`}>
              <div className={`lg:col-span-6 space-y-5 ${copyOrderCls}`}>
                <p className="font-mono-tabular text-xs uppercase tracking-[0.2em] font-semibold" style={{ color: section.textColor || accentColor }}>
                  {section.badgeText || `${store.name} · Hardware Release`}
                </p>
                <h1 className={`${theme.headingFont} text-4xl lg:text-5xl font-bold ${hasCustomText ? '' : theme.textPrimary} leading-[1.08] tracking-tight`} style={secTextStyle}>
                  {section.title}
                </h1>
                {section.subtitle && (
                  <p className={`text-sm ${hasCustomText ? '' : theme.textMuted} leading-relaxed max-w-xl ${paraAlignCls}`} style={secMutedStyle}>{section.subtitle}</p>
                )}
                {renderSectionBody(section, `max-w-xl ${paraAlignCls}`)}
                {flagship && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                    {Object.entries(flagship.attributes || {})
                      .slice(0, 3)
                      .map(([k, v]) => (
                        <div key={k} className={`p-3 ${theme.surfaceBg} border ${theme.borderClass}`}>
                          <p className={`text-[10px] uppercase tracking-wider ${theme.textMuted}`}>{k}</p>
                          <p className={`font-mono-tabular text-xs font-semibold ${theme.textPrimary} mt-1`}>{v}</p>
                        </div>
                      ))}
                  </div>
                )}
                <div className={`flex flex-wrap gap-3 pt-2 ${flexAlignCls}`}>
                  <button
                    type="button"
                    onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                    style={{ backgroundColor: accentColor, color: accentFg }}
                    className={`px-6 py-3 text-xs font-semibold inline-flex items-center gap-2 hover:opacity-90 ${btnRadius}`}
                  >
                    {section.ctaLabel || 'Browse Specifications'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      section.secondaryCtaLabel
                        ? navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)
                        : setSubPage({ kind: 'account' })
                    }
                    style={secTextStyle}
                    className={`px-5 py-3 text-xs font-medium ${hasCustomText ? '' : theme.textPrimary} border ${theme.borderClass} hover:opacity-80 ${btnRadius}`}
                  >
                    {section.secondaryCtaLabel || 'Enterprise & B2B Quotes'}
                  </button>
                </div>
              </div>
              <div className={`lg:col-span-6 ${imgFirstCls}`}>
                <div className={`aspect-[16/10] ${theme.surfaceBg} border ${theme.borderClass} overflow-hidden`}>
                  <SafeImage
                    src={section.imageUrl || products[0]?.images[0]}
                    alt={section.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </section>
        );
      }

      // 3. EDITORIAL-WARM (Token-accurate warm storytelling showcase)
      if (theme.heroLayout === 'editorial-warm') {
        return (
          <section key={section.id} className={`${containerMaxClass} mx-auto px-6 py-12 lg:py-16`}>
            <div style={secRootStyle} className={`grid grid-cols-1 lg:grid-cols-12 gap-10 items-center ${hasCustomBg ? '' : theme.surfaceBg} border ${theme.borderClass} rounded-3xl p-6 lg:p-10`}>
              <div className={`lg:col-span-5 space-y-5 ${copyOrderCls}`}>
                <p className="text-xs font-medium tracking-wide" style={{ color: section.textColor || accentColor }}>{section.badgeText || store.tagline}</p>
                <h1 className={`${theme.headingFont} text-4xl lg:text-5xl ${hasCustomText ? '' : theme.textPrimary} leading-[1.1]`} style={secTextStyle}>{section.title}</h1>
                {section.subtitle && (
                  <p className={`text-sm ${hasCustomText ? '' : theme.textMuted} leading-relaxed ${paraAlignCls}`} style={secMutedStyle}>{section.subtitle}</p>
                )}
                {renderSectionBody(section, paraAlignCls)}
                <div className={`flex flex-wrap gap-3 ${flexAlignCls}`}>
                  <button
                    type="button"
                    onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                    style={{ backgroundColor: primaryColor, color: primaryFg }}
                    className={`px-6 py-3 text-xs font-medium inline-flex items-center gap-2 hover:opacity-90 ${btnRadius}`}
                  >
                    {section.ctaLabel || 'Shop the Room'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  {section.secondaryCtaLabel && (
                    <button
                      type="button"
                      onClick={() => navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)}
                      style={secTextStyle}
                      className={`px-5 py-3 text-xs font-medium border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} hover:opacity-80 ${btnRadius}`}
                    >
                      {section.secondaryCtaLabel}
                    </button>
                  )}
                </div>
              </div>
              <div className={`lg:col-span-7 aspect-[16/10] rounded-2xl overflow-hidden ${imgFirstCls}`}>
                <SafeImage
                  src={section.imageUrl || products[0]?.images[0]}
                  alt={section.title}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </section>
        );
      }

      // 4. RETAIL-BANNER (Token-accurate high-conversion retail banner + value strip)
      if (theme.heroLayout === 'retail-banner') {
        return (
          <section key={section.id} style={secRootStyle} className={`${hasCustomBg ? '' : theme.surfaceBg} border-b ${theme.borderClass}`}>
            <div className={`${containerMaxClass} mx-auto px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center`}>
              <div className={`lg:col-span-6 space-y-4 ${copyOrderCls}`}>
                <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: section.textColor || accentColor }}>{section.badgeText || `${store.name} Direct`}</p>
                <h1 className={`${theme.headingFont} text-3xl lg:text-5xl font-bold ${hasCustomText ? '' : theme.textPrimary} tracking-tight leading-[1.1]`} style={secTextStyle}>
                  {section.title}
                </h1>
                {section.subtitle && (
                  <p className={`text-sm ${hasCustomText ? '' : theme.textMuted} leading-relaxed max-w-lg ${paraAlignCls}`} style={secMutedStyle}>{section.subtitle}</p>
                )}
                {renderSectionBody(section, `max-w-lg ${paraAlignCls}`)}
                <div className={`flex flex-wrap gap-3 pt-1 ${flexAlignCls}`}>
                  <button
                    type="button"
                    onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                    style={{ backgroundColor: accentColor, color: accentFg }}
                    className={`px-6 py-3 text-sm font-semibold hover:opacity-90 ${btnRadius}`}
                  >
                    {section.ctaLabel || 'Shop All Products'}
                  </button>
                  {section.secondaryCtaLabel && (
                    <button
                      type="button"
                      onClick={() => navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)}
                      style={secTextStyle}
                      className={`px-5 py-3 text-sm font-semibold border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} hover:opacity-80 ${btnRadius}`}
                    >
                      {section.secondaryCtaLabel}
                    </button>
                  )}
                </div>
              </div>
              <div className={`lg:col-span-6 aspect-[16/9] rounded-xl overflow-hidden border ${theme.borderClass} ${theme.pageBg} ${imgFirstCls}`}>
                <SafeImage
                  src={section.imageUrl || products[0]?.images[0]}
                  alt={section.title}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className={`border-t ${theme.borderClass} ${theme.pageBg}`}>
              <div className={`${containerMaxClass} mx-auto px-6 py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs ${theme.textMuted}`}>
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
                  <span>Tracked multi-zone delivery &amp; local studio pickup</span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
                  <span>Verified tax calculation &amp; transparent checkout totals</span>
                </div>
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
                  <span>30-day RMA returns, exchanges &amp; store credit</span>
                </div>
              </div>
            </div>
          </section>
        );
      }

      // 5. ARTISAN-MONOGRAPH (Token-accurate double-bordered craft monograph)
      if (theme.heroLayout === 'artisan-monograph') {
        return (
          <section key={section.id} className={`${containerMaxClass} mx-auto px-6 py-12`}>
            <div className={`border-2 ${theme.borderClass} p-2`}>
              <div style={secRootStyle} className={`border ${theme.borderClass} ${hasCustomBg ? '' : theme.surfaceBg} p-8 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center`}>
                <div className={`lg:col-span-5 space-y-5 ${copyOrderCls}`}>
                  <p className="font-mono-tabular text-[11px] uppercase tracking-[0.2em]" style={{ color: section.textColor || accentColor }}>
                    {section.badgeText || 'STUDIO MONOGRAPH · SMALL BATCH'}
                  </p>
                  <h1 className={`${theme.headingFont} text-4xl lg:text-6xl ${hasCustomText ? '' : theme.textPrimary} leading-[1.05]`} style={secTextStyle}>{section.title}</h1>
                  {section.subtitle && (
                    <p className={`text-sm ${hasCustomText ? '' : theme.textMuted} leading-relaxed ${paraAlignCls}`} style={secMutedStyle}>{section.subtitle}</p>
                  )}
                  {renderSectionBody(section, paraAlignCls)}
                  <div className={`flex flex-wrap gap-3 ${flexAlignCls}`}>
                    <button
                      type="button"
                      onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                      style={{ backgroundColor: primaryColor, color: primaryFg }}
                      className={`px-6 py-3 text-xs tracking-[0.15em] uppercase hover:opacity-90 ${btnRadius}`}
                    >
                      {section.ctaLabel || 'View Studio Editions'}
                    </button>
                    {section.secondaryCtaLabel && (
                      <button
                        type="button"
                        onClick={() => navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)}
                        style={secTextStyle}
                        className={`px-5 py-3 text-xs tracking-[0.15em] uppercase border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} hover:opacity-80 ${btnRadius}`}
                      >
                        {section.secondaryCtaLabel}
                      </button>
                    )}
                  </div>
                </div>
                <div className={`lg:col-span-7 aspect-[16/10] border ${theme.borderClass} overflow-hidden ${imgFirstCls}`}>
                  <SafeImage
                    src={section.imageUrl || products[0]?.images[0]}
                    alt={section.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </section>
        );
      }

      // 6. HERITAGE-ARCH
      if (theme.heroLayout === 'heritage-arch') {
        return (
          <section key={section.id} className={`${containerMaxClass} mx-auto px-6 py-12`}>
            <div className={`border-2 ${theme.borderClass} p-3`}>
              <div style={secRootStyle} className={`${hasCustomBg ? '' : theme.surfaceBg} border ${theme.borderClass} p-8 lg:p-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center`}>
                <div className={`lg:col-span-6 space-y-5 ${copyOrderCls}`}>
                  <p className="text-xs font-semibold uppercase tracking-[0.22em]" style={{ color: section.textColor || accentColor }}>
                    {section.badgeText || `${theme.name} · ${store.name}`}
                  </p>
                  <h1 className={`${theme.headingFont} text-4xl lg:text-6xl ${hasCustomText ? '' : theme.textPrimary} leading-[1.06]`} style={secTextStyle}>
                    {section.title}
                  </h1>
                  {section.subtitle && (
                    <p className={`text-sm ${hasCustomText ? '' : theme.textMuted} leading-relaxed max-w-lg ${paraAlignCls}`} style={secMutedStyle}>{section.subtitle}</p>
                  )}
                  {renderSectionBody(section, `max-w-lg ${paraAlignCls}`)}
                  <div className={`flex flex-wrap gap-3 ${flexAlignCls}`}>
                    <button
                      type="button"
                      onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                      style={{ backgroundColor: primaryColor, color: primaryFg }}
                      className={`px-7 py-3 text-xs font-semibold uppercase tracking-[0.18em] hover:opacity-90 ${btnRadius}`}
                    >
                      {section.ctaLabel || 'Explore Heritage'}
                    </button>
                    {section.secondaryCtaLabel && (
                      <button
                        type="button"
                        onClick={() => navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)}
                        style={secTextStyle}
                        className={`px-6 py-3 text-xs font-semibold uppercase tracking-[0.18em] border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} hover:opacity-80 ${btnRadius}`}
                      >
                        {section.secondaryCtaLabel}
                      </button>
                    )}
                  </div>
                </div>
                <div className={`lg:col-span-6 ${imgFirstCls}`}>
                  <div className={`aspect-[4/4] rounded-t-full overflow-hidden border-2 ${theme.borderClass}`}>
                    <SafeImage src={section.imageUrl || products[0]?.images[0]} alt={section.title} className="w-full h-full object-cover" />
                  </div>
                </div>
              </div>
            </div>
          </section>
        );
      }

      // 7. DARK-SHOWCASE
      if (theme.heroLayout === 'dark-showcase') {
        return (
          <section key={section.id} style={secRootStyle} className={`border-b ${theme.borderClass} ${hasCustomBg ? '' : theme.pageBg}`}>
            <div className={`${containerMaxClass} mx-auto px-6 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center`}>
              <div className={`lg:col-span-6 space-y-5 ${copyOrderCls}`}>
                <p className="text-xs font-mono-tabular uppercase tracking-[0.24em]" style={{ color: section.textColor || accentColor }}>
                  {section.badgeText || `${theme.name} · Private Collection`}
                </p>
                <h1 className={`${theme.headingFont} text-4xl lg:text-6xl ${hasCustomText ? '' : theme.textPrimary} leading-[1.04]`} style={secTextStyle}>
                  {section.title}
                </h1>
                {section.subtitle && (
                  <p className={`text-sm ${hasCustomText ? '' : theme.textMuted} leading-relaxed max-w-lg ${paraAlignCls}`} style={secMutedStyle}>{section.subtitle}</p>
                )}
                {renderSectionBody(section, `max-w-lg ${paraAlignCls}`)}
                <div className={`flex flex-wrap gap-3 ${flexAlignCls}`}>
                  <button
                    type="button"
                    onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                    style={{ backgroundColor: accentColor, color: accentFg }}
                    className={`px-7 py-3 text-xs font-bold uppercase tracking-[0.18em] hover:opacity-90 ${btnRadius}`}
                  >
                    {section.ctaLabel || 'Discover Collection'}
                  </button>
                  {section.secondaryCtaLabel && (
                    <button
                      type="button"
                      onClick={() => navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)}
                      style={secTextStyle}
                      className={`px-6 py-3 text-xs font-bold uppercase tracking-[0.18em] border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} hover:opacity-80 ${btnRadius}`}
                    >
                      {section.secondaryCtaLabel}
                    </button>
                  )}
                </div>
              </div>
              <div className={`lg:col-span-6 ${imgFirstCls}`}>
                <div className={`aspect-[16/10] border ${theme.borderClass} overflow-hidden`}>
                  <SafeImage src={section.imageUrl || products[0]?.images[0]} alt={section.title} className="w-full h-full object-cover" />
                </div>
              </div>
            </div>
          </section>
        );
      }

      // 8. CATALOG-B2B
      if (theme.heroLayout === 'catalog-b2b') {
        return (
          <section key={section.id} style={secRootStyle} className={`${hasCustomBg ? '' : theme.surfaceBg} border-b ${theme.borderClass}`}>
            <div className={`${containerMaxClass} mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center`}>
              <div className={`lg:col-span-7 space-y-3 ${copyOrderCls}`}>
                <p className="text-xs font-mono-tabular uppercase tracking-wider font-semibold" style={{ color: section.textColor || accentColor }}>
                  {section.badgeText || `${store.name} · Wholesale & Direct Procurement`}
                </p>
                <h1 className={`${theme.headingFont} text-3xl lg:text-4xl font-bold ${hasCustomText ? '' : theme.textPrimary}`} style={secTextStyle}>{section.title}</h1>
                {section.subtitle && (
                  <p className={`text-sm ${hasCustomText ? '' : theme.textMuted} max-w-2xl ${paraAlignCls}`} style={secMutedStyle}>{section.subtitle}</p>
                )}
                {renderSectionBody(section, `max-w-2xl ${paraAlignCls}`)}
                <div className={`flex flex-wrap gap-3 pt-2 ${flexAlignCls}`}>
                  <button
                    type="button"
                    onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                    style={{ backgroundColor: primaryColor, color: primaryFg }}
                    className={`px-5 py-2.5 text-xs font-semibold hover:opacity-90 ${btnRadius}`}
                  >
                    {section.ctaLabel || 'Browse SKU Sheet'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      section.secondaryCtaLabel
                        ? navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)
                        : setSubPage({ kind: 'account' })
                    }
                    style={secTextStyle}
                    className={`px-5 py-2.5 text-xs font-semibold border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} ${btnRadius}`}
                  >
                    {section.secondaryCtaLabel || 'Request Net-30 Quote'}
                  </button>
                </div>
              </div>
              <div data-sf-media="" className={`lg:col-span-5 aspect-[16/9] rounded-lg overflow-hidden border ${theme.borderClass} ${imgFirstCls}`}>
                <SafeImage src={section.imageUrl || products[0]?.images[0]} alt={section.title} className="w-full h-full object-cover" />
              </div>
            </div>
          </section>
        );
      }

      // 9. BOLD-GRID
      if (theme.heroLayout === 'bold-grid') {
        return (
          <section key={section.id} className={`${containerMaxClass} mx-auto px-6 py-10`}>
            <div data-sf-hero-card="" style={secRootStyle} className={`grid grid-cols-1 lg:grid-cols-12 border-2 ${theme.borderClass} ${hasCustomBg ? '' : theme.surfaceBg} overflow-hidden`}>
              <div className={`lg:col-span-6 p-8 lg:p-12 flex flex-col justify-between gap-6 ${copyOrderCls}`}>
                <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: section.textColor || accentColor }}>
                  {section.badgeText || theme.name}
                </p>
                <div>
                  <h1 className={`${theme.headingFont} text-4xl lg:text-5xl font-extrabold uppercase ${hasCustomText ? '' : theme.textPrimary} leading-[1.02]`} style={secTextStyle}>
                    {section.title}
                  </h1>
                  {section.subtitle && (
                    <p className={`text-sm ${hasCustomText ? '' : theme.textMuted} mt-4 leading-relaxed ${paraAlignCls}`} style={secMutedStyle}>{section.subtitle}</p>
                  )}
                  {renderSectionBody(section, `mt-3 ${paraAlignCls}`)}
                </div>
                <div className={`flex flex-wrap gap-3 ${flexAlignCls}`}>
                  <button
                    type="button"
                    onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                    style={{ backgroundColor: primaryColor, color: primaryFg }}
                    className={`w-fit ${btnAlignCls} px-7 py-3 text-xs font-bold uppercase tracking-wider hover:opacity-90 ${btnRadius}`}
                  >
                    {section.ctaLabel || 'Shop Drop'}
                  </button>
                  {section.secondaryCtaLabel && (
                    <button
                      type="button"
                      onClick={() => navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)}
                      style={secTextStyle}
                      className={`px-6 py-3 text-xs font-bold uppercase tracking-wider border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} hover:opacity-80 ${btnRadius}`}
                    >
                      {section.secondaryCtaLabel}
                    </button>
                  )}
                </div>
              </div>
              <div className={`lg:col-span-6 aspect-[4/3] lg:aspect-auto ${imgFirstCls}`}>
                <SafeImage src={section.imageUrl || products[0]?.images[0]} alt={section.title} className="w-full h-full object-cover" />
              </div>
            </div>
          </section>
        );
      }

      // 10. FULL-BLEED-SCRIM (Cinematic campaign banner with WCAG-safe measured dark contrast scrim)
      if (theme.heroLayout === 'full-bleed-scrim') {
        return (
          <section key={section.id} style={secRootStyle} className={`relative border-b ${theme.borderClass} overflow-hidden min-h-[480px] lg:min-h-[560px] flex items-end`}>
            <SafeImage
              src={section.imageUrl || products[0]?.images[0]}
              alt={section.title}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/15" style={section.overlayOpacity !== undefined ? { opacity: section.overlayOpacity / 100 } : undefined} />
            <div className={`relative z-10 ${containerMaxClass} mx-auto w-full px-6 py-14 lg:py-20`}>
              <div className={`max-w-2xl space-y-4 ${paraAlignCls}`}>
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-white/80" style={secMutedStyle}>
                  {section.badgeText || `${theme.name} · ${store.name}`}
                </p>
                <h1 className={`${theme.headingFont} text-4xl lg:text-6xl text-white leading-[1.05]`} style={secTextStyle}>
                  {section.title}
                </h1>
                {section.subtitle && (
                  <p className={`text-sm lg:text-base text-white/85 leading-relaxed max-w-xl ${paraAlignCls}`} style={secMutedStyle}>{section.subtitle}</p>
                )}
                {section.body && (
                  <p className={`text-sm text-white/80 leading-relaxed whitespace-pre-line max-w-xl ${paraAlignCls}`} style={secMutedStyle}>{section.body}</p>
                )}
                <div className={`pt-2 flex flex-wrap gap-3 ${flexAlignCls}`}>
                  <button
                    type="button"
                    onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                    style={{ backgroundColor: accentColor, color: accentFg }}
                    className={`px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.18em] inline-flex items-center gap-2 hover:opacity-90 ${btnRadius}`}
                  >
                    {section.ctaLabel || 'Explore Collection'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  {section.secondaryCtaLabel && (
                    <button
                      type="button"
                      onClick={() => navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)}
                      className={`px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.18em] border border-white/40 text-white hover:bg-white/10 ${btnRadius}`}
                    >
                      {section.secondaryCtaLabel}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>
        );
      }

      // 11. BENTO-MOSAIC (Asymmetric 3-tile campaign + spotlight grid)
      if (theme.heroLayout === 'bento-mosaic') {
        const spotA = products[1] ?? products[0];
        const spotB = products[2] ?? products[0];
        return (
          <section key={section.id} className={`${containerMaxClass} mx-auto px-6 py-10`}>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div data-sf-hero-card="" style={secRootStyle} className={`lg:col-span-7 ${hasCustomBg ? '' : theme.surfaceBg} border ${theme.borderClass} rounded-2xl p-8 lg:p-10 flex flex-col justify-between gap-6 ${copyOrderCls}`}>
                <p className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: section.textColor || accentColor }}>
                  {section.badgeText || `${theme.name} · Featured Drop`}
                </p>
                <div className="space-y-4">
                  <h1 className={`${theme.headingFont} text-3xl lg:text-5xl font-bold ${hasCustomText ? '' : theme.textPrimary} leading-[1.06]`} style={secTextStyle}>
                    {section.title}
                  </h1>
                  {section.subtitle && (
                    <p className={`text-sm ${hasCustomText ? '' : theme.textMuted} leading-relaxed max-w-xl ${paraAlignCls}`} style={secMutedStyle}>{section.subtitle}</p>
                  )}
                  {renderSectionBody(section, `max-w-xl ${paraAlignCls}`)}
                </div>
                <div className={`flex flex-wrap items-center gap-3 ${flexAlignCls}`}>
                  <button
                    type="button"
                    onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                    style={{ backgroundColor: primaryColor, color: primaryFg }}
                    className={`px-6 py-3 text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-90 ${btnRadius}`}
                  >
                    {section.ctaLabel || 'Shop Collection'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      section.secondaryCtaLabel
                        ? navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)
                        : setSubPage({ kind: 'catalog' })
                    }
                    style={secTextStyle}
                    className={`px-5 py-3 text-xs font-semibold border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} hover:opacity-80 ${btnRadius}`}
                  >
                    {section.secondaryCtaLabel || `${products.length} Live Items`}
                  </button>
                </div>
              </div>
              <div className={`lg:col-span-5 grid grid-cols-2 gap-4 ${imgFirstCls}`}>
                <div data-sf-media="" className={`col-span-2 aspect-[16/9] rounded-2xl overflow-hidden border ${theme.borderClass} ${theme.surfaceBg}`}>
                  <SafeImage src={section.imageUrl || products[0]?.images[0]} alt={section.title} className="w-full h-full object-cover" />
                </div>
                {spotA && (
                  <button
                    type="button"
                    data-sf-hero-card=""
                    onClick={() => openProduct(spotA)}
                    className={`p-4 text-left rounded-xl border ${theme.borderClass} ${theme.surfaceBg} hover:opacity-90 transition flex flex-col justify-between`}
                  >
                    <p className={`text-[11px] uppercase tracking-wider ${theme.textMuted}`}>Spotlight 01</p>
                    <p className={`${theme.headingFont} text-sm font-semibold ${theme.textPrimary} line-clamp-1 mt-1`}>{spotA.title}</p>
                    <p className="font-mono-tabular text-xs mt-2 font-semibold" style={{ color: accentColor }}>{formatMoney(spotA.price)}</p>
                  </button>
                )}
                {spotB && (
                  <button
                    type="button"
                    data-sf-hero-card=""
                    onClick={() => openProduct(spotB)}
                    className={`p-4 text-left rounded-xl border ${theme.borderClass} ${theme.surfaceBg} hover:opacity-90 transition flex flex-col justify-between`}
                  >
                    <p className={`text-[11px] uppercase tracking-wider ${theme.textMuted}`}>Spotlight 02</p>
                    <p className={`${theme.headingFont} text-sm font-semibold ${theme.textPrimary} line-clamp-1 mt-1`}>{spotB.title}</p>
                    <p className="font-mono-tabular text-xs mt-2 font-semibold" style={{ color: accentColor }}>{formatMoney(spotB.price)}</p>
                  </button>
                )}
              </div>
            </div>
          </section>
        );
      }

      // 12. ASYMMETRIC-OVERLAP (Editorial framed offset panel + portrait art direction)
      if (theme.heroLayout === 'asymmetric-overlap') {
        return (
          <section key={section.id} className={`${containerMaxClass} mx-auto px-6 py-12 lg:py-16`}>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div style={secRootStyle} className={`lg:col-span-6 ${hasCustomBg ? '' : theme.surfaceBg} border ${theme.borderClass} p-8 lg:p-12 space-y-5 relative z-10 ${copyOrderCls}`}>
                <p className="text-xs uppercase tracking-[0.22em]" style={{ color: section.textColor || accentColor }}>
                  {section.badgeText || theme.category}
                </p>
                <h1 className={`${theme.headingFont} text-4xl lg:text-5xl ${hasCustomText ? '' : theme.textPrimary} leading-[1.08]`} style={secTextStyle}>
                  {section.title}
                </h1>
                {section.subtitle && (
                  <p className={`text-sm ${hasCustomText ? '' : theme.textMuted} leading-relaxed ${paraAlignCls}`} style={secMutedStyle}>{section.subtitle}</p>
                )}
                {renderSectionBody(section, paraAlignCls)}
                <div className={`flex flex-wrap gap-3 ${flexAlignCls}`}>
                  <button
                    type="button"
                    onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                    style={{ backgroundColor: primaryColor, color: primaryFg }}
                    className={`px-7 py-3 text-xs font-semibold uppercase tracking-[0.16em] inline-flex items-center gap-2 hover:opacity-90 ${btnRadius}`}
                  >
                    {section.ctaLabel || 'Explore Edit'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  {section.secondaryCtaLabel && (
                    <button
                      type="button"
                      onClick={() => navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)}
                      style={secTextStyle}
                      className={`px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} hover:opacity-80 ${btnRadius}`}
                    >
                      {section.secondaryCtaLabel}
                    </button>
                  )}
                </div>
              </div>
              <div className={`lg:col-span-6 grid grid-cols-12 gap-4 items-end ${imgFirstCls}`}>
                <div className={`col-span-8 aspect-[3/4] overflow-hidden border ${theme.borderClass} ${theme.surfaceBg}`}>
                  <SafeImage src={section.imageUrl || products[0]?.images[0]} alt={section.title} className="w-full h-full object-cover" />
                </div>
                <div className={`col-span-4 aspect-[3/4] overflow-hidden border ${theme.borderClass} ${theme.surfaceBg}`}>
                  <SafeImage src={products[1]?.images[0] || products[0]?.images[0]} alt={products[1]?.title || section.title} className="w-full h-full object-cover" />
                </div>
              </div>
            </div>
          </section>
        );
      }

      // 13. MINIMAL-TYPO (Typography-first Swiss / Zen architectural banner)
      if (theme.heroLayout === 'minimal-typo') {
        return (
          <section key={section.id} style={secRootStyle} className={`border-b ${theme.borderClass} ${hasCustomBg ? '' : theme.pageBg}`}>
            <div className={`${containerMaxClass} mx-auto px-6 py-12 lg:py-16 space-y-8`}>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
                <div className="lg:col-span-8">
                  <p className="text-xs font-mono-tabular uppercase tracking-[0.22em] mb-3" style={{ color: section.textColor || accentColor }}>
                    {section.badgeText || `${store.name} · ${theme.category}`}
                  </p>
                  <h1 className={`${theme.headingFont} text-4xl lg:text-6xl ${hasCustomText ? '' : theme.textPrimary} leading-[1.03] tracking-tight`} style={secTextStyle}>
                    {section.title}
                  </h1>
                </div>
                <div className="lg:col-span-4 space-y-4">
                  {section.subtitle && (
                    <p className={`text-sm ${hasCustomText ? '' : theme.textMuted} leading-relaxed ${paraAlignCls}`} style={secMutedStyle}>{section.subtitle}</p>
                  )}
                  {renderSectionBody(section, paraAlignCls)}
                  <div className={`flex flex-wrap gap-3 ${flexAlignCls}`}>
                    <button
                      type="button"
                      onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                      style={{ backgroundColor: primaryColor, color: primaryFg }}
                      className={`px-6 py-3 text-xs font-semibold uppercase tracking-[0.18em] inline-flex items-center gap-2 hover:opacity-90 ${btnRadius}`}
                    >
                      {section.ctaLabel || 'View Index'}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    {section.secondaryCtaLabel && (
                      <button
                        type="button"
                        onClick={() => navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)}
                        style={secTextStyle}
                        className={`px-5 py-3 text-xs font-semibold uppercase tracking-[0.18em] border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} hover:opacity-80 ${btnRadius}`}
                      >
                        {section.secondaryCtaLabel}
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <div className={`aspect-[21/8] w-full overflow-hidden border ${theme.borderClass} ${theme.surfaceBg}`}>
                <SafeImage src={section.imageUrl || products[0]?.images[0]} alt={section.title} className="w-full h-full object-cover" />
              </div>
            </div>
          </section>
        );
      }

      // 14. SPLIT-REVERSED (Media-left + elevated color-grounded content right)
      if (theme.heroLayout === 'split-reversed') {
        return (
          <section key={section.id} style={secRootStyle} className={`border-b ${theme.borderClass} ${hasCustomBg ? '' : theme.surfaceBg}`}>
            <div className={`${containerMaxClass} mx-auto px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center`}>
              <div className={`lg:col-span-6 aspect-[4/3] overflow-hidden rounded-2xl border ${theme.borderClass} ${imgFirstCls}`}>
                <SafeImage src={section.imageUrl || products[0]?.images[0]} alt={section.title} className="w-full h-full object-cover" />
              </div>
              <div className={`lg:col-span-6 space-y-5 ${copyOrderCls}`}>
                <p className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: section.textColor || accentColor }}>
                  {section.badgeText || `${theme.name} · Direct Craft`}
                </p>
                <h1 className={`${theme.headingFont} text-3xl lg:text-5xl ${hasCustomText ? '' : theme.textPrimary} leading-[1.08]`} style={secTextStyle}>
                  {section.title}
                </h1>
                {section.subtitle && (
                  <p className={`text-sm ${hasCustomText ? '' : theme.textMuted} leading-relaxed max-w-lg ${paraAlignCls}`} style={secMutedStyle}>{section.subtitle}</p>
                )}
                {renderSectionBody(section, `max-w-lg ${paraAlignCls}`)}
                <div className={`flex flex-wrap gap-3 pt-1 ${flexAlignCls}`}>
                  <button
                    type="button"
                    onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                    style={{ backgroundColor: primaryColor, color: primaryFg }}
                    className={`px-6 py-3 text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-90 ${btnRadius}`}
                  >
                    {section.ctaLabel || 'Browse Catalog'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  {section.secondaryCtaLabel && (
                    <button
                      type="button"
                      onClick={() => navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)}
                      style={secTextStyle}
                      className={`px-5 py-3 text-xs font-semibold uppercase tracking-wider border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} hover:opacity-80 ${btnRadius}`}
                    >
                      {section.secondaryCtaLabel}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>
        );
      }

      // 15. MARKETPLACE-STRIP (High-velocity retail hero + live inline department jump bar)
      if (theme.heroLayout === 'marketplace-strip') {
        return (
          <section key={section.id} style={secRootStyle} className={`${hasCustomBg ? '' : theme.surfaceBg} border-b ${theme.borderClass}`}>
            <div className={`${containerMaxClass} mx-auto px-6 py-8 lg:py-12 space-y-6`}>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className={`lg:col-span-7 space-y-4 ${copyOrderCls}`}>
                  <p className="text-xs font-bold uppercase tracking-wider" style={{ color: section.textColor || accentColor }}>
                    {section.badgeText || `${store.name} · Instant Dispatch`}
                  </p>
                  <h1 className={`${theme.headingFont} text-3xl lg:text-5xl font-bold ${hasCustomText ? '' : theme.textPrimary} leading-[1.08]`} style={secTextStyle}>
                    {section.title}
                  </h1>
                  {section.subtitle && (
                    <p className={`text-sm ${hasCustomText ? '' : theme.textMuted} max-w-xl leading-relaxed ${paraAlignCls}`} style={secMutedStyle}>{section.subtitle}</p>
                  )}
                  {renderSectionBody(section, `max-w-xl ${paraAlignCls}`)}
                  <div className={`flex flex-wrap gap-3 pt-1 ${flexAlignCls}`}>
                    <button
                      type="button"
                      onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                      style={{ backgroundColor: accentColor, color: accentFg }}
                      className={`px-6 py-3 text-xs font-bold uppercase tracking-wider hover:opacity-90 ${btnRadius}`}
                    >
                      {section.ctaLabel || 'Shop Departments'}
                    </button>
                    {section.secondaryCtaLabel && (
                      <button
                        type="button"
                        onClick={() => navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)}
                        style={secTextStyle}
                        className={`px-5 py-3 text-xs font-bold uppercase tracking-wider border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} hover:opacity-80 ${btnRadius}`}
                      >
                        {section.secondaryCtaLabel}
                      </button>
                    )}
                  </div>
                </div>
                <div className={`lg:col-span-5 aspect-[16/10] rounded-xl overflow-hidden border ${theme.borderClass} ${imgFirstCls}`}>
                  <SafeImage src={section.imageUrl || products[0]?.images[0]} alt={section.title} className="w-full h-full object-cover" />
                </div>
              </div>
              {categories.length > 0 && (
                <div className={`pt-4 border-t ${theme.borderClass} flex flex-wrap items-center gap-2`}>
                  <span className={`text-xs font-semibold ${theme.textMuted} mr-1`}>Departments:</span>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.id);
                        setSubPage({ kind: 'catalog', categoryId: cat.id });
                      }}
                      className={`px-3 py-1.5 text-xs font-medium border ${theme.borderClass} ${theme.pageBg} ${theme.textPrimary} hover:opacity-80 ${btnRadius}`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        );
      }

      // 16. GALLERY — Centered Architectural Hero (Minimal Luxury, Nordic Form, etc.)
      return (
        <section key={section.id} style={secRootStyle} className={`${containerMaxClass} mx-auto px-6 pt-10 pb-16`}>
          <div className={`${align === 'left' ? 'text-left mr-auto' : align === 'right' ? 'text-right ml-auto' : 'text-center mx-auto'} max-w-2xl mb-10`}>
            <p className="text-[11px] uppercase tracking-[0.26em] mb-3" style={{ color: section.textColor || accentColor }}>{section.badgeText || store.tagline}</p>
            <h1 className={`${theme.headingFont} text-5xl lg:text-6xl ${hasCustomText ? '' : theme.textPrimary} leading-[1.06] font-normal`} style={secTextStyle}>
              {section.title}
            </h1>
            {section.subtitle && (
              <p className={`mt-4 text-sm ${hasCustomText ? '' : theme.textMuted} leading-relaxed`} style={secMutedStyle}>{section.subtitle}</p>
            )}
            {renderSectionBody(section, `mt-3 ${paraAlignCls}`)}
            <div className={`mt-7 flex flex-wrap gap-3 ${align === 'left' ? 'justify-start' : align === 'right' ? 'justify-end' : 'justify-center'}`}>
              <button
                type="button"
                onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                style={{ backgroundColor: primaryColor, color: primaryFg }}
                className={`px-8 py-3 text-xs uppercase tracking-[0.2em] hover:opacity-90 ${btnRadius}`}
              >
                {section.ctaLabel || 'Explore Collection'}
              </button>
              {section.secondaryCtaLabel && (
                <button
                  type="button"
                  onClick={() => navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)}
                  style={secTextStyle}
                  className={`px-6 py-3 text-xs uppercase tracking-[0.2em] border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} hover:opacity-80 ${btnRadius}`}
                >
                  {section.secondaryCtaLabel}
                </button>
              )}
            </div>
          </div>
          <div data-sf-media="" className={`aspect-[16/8] w-full overflow-hidden ${theme.surfaceBg}`}>
            <SafeImage
              src={section.imageUrl || products[0]?.images[0]}
              alt={section.title}
              className="w-full h-full object-cover"
            />
          </div>
        </section>
      );
    }

    if (section.type === 'featured-products') {
      const effectiveCols = section.columns ?? (!previewThemeOverride ? effectiveThemeConfig?.gridColumns : undefined) ?? 3;
      const showcase = products.slice(0, effectiveCols === 4 ? 8 : 6);
      const headerLayoutCls =
        align === 'center'
          ? 'flex flex-col items-center text-center gap-3 mb-10'
          : align === 'right'
            ? 'flex flex-col items-end text-right gap-3 mb-10'
            : 'flex flex-wrap items-end justify-between gap-4 mb-10';
      return (
        <section key={section.id} style={secRootStyle} className={`${containerMaxClass} mx-auto px-6 py-14`}>
          <div className={headerLayoutCls}>
            <div>
              {renderSectionBadge(section)}
              <h2 className={`${theme.headingFont} text-3xl lg:text-4xl ${hasCustomText ? '' : theme.textPrimary}`} style={secTextStyle}>{section.title}</h2>
              {section.subtitle && <p className={`text-sm mt-1.5 ${hasCustomText ? '' : theme.textMuted}`} style={secMutedStyle}>{section.subtitle}</p>}
              {renderSectionBody(section, `mt-2 max-w-2xl ${paraAlignCls}`)}
            </div>
            <div className={`flex flex-wrap items-center gap-3 ${flexAlignCls}`}>
              <button
                type="button"
                onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                style={secTextStyle}
                className={`text-xs uppercase tracking-[0.16em] inline-flex items-center gap-1.5 ${hasCustomText ? '' : theme.textPrimary} hover:opacity-75`}
              >
                {section.ctaLabel || 'View All'}
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              {section.secondaryCtaLabel && (
                <button
                  type="button"
                  onClick={() => navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)}
                  style={secTextStyle}
                  className={`px-3.5 py-1.5 text-xs border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} hover:opacity-80 ${btnRadius}`}
                >
                  {section.secondaryCtaLabel}
                </button>
              )}
            </div>
          </div>
          <div className={`grid text-left ${resolveGridCols(section.columns)}`}>{showcase.map((p, idx) => renderProductCard(p, idx))}</div>
        </section>
      );
    }

    if (section.type === 'collection-grid') {
      const effectiveCols = section.columns ?? (!previewThemeOverride ? effectiveThemeConfig?.gridColumns : undefined) ?? 4;
      return (
        <section key={section.id} style={secRootStyle} className={`border-y ${theme.borderClass} py-14`}>
          <div className={`${containerMaxClass} mx-auto px-6`}>
            {renderSectionBadge(section)}
            <h2 className={`${theme.headingFont} text-2xl lg:text-3xl ${hasCustomText ? '' : theme.textPrimary}`} style={secTextStyle}>{section.title}</h2>
            {section.subtitle && <p className={`text-sm mt-1 ${hasCustomText ? '' : theme.textMuted}`} style={secMutedStyle}>{section.subtitle}</p>}
            {renderSectionBody(section, `mt-2 max-w-2xl ${paraAlignCls}`)}
            <div className={`mt-8 grid text-left ${resolveGridCols(effectiveCols)}`}>
              {categories.map((cat) => {
                const count = products.filter((p) => p.categoryId === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    data-sf-card=""
                    onClick={() => {
                      setSelectedCategory(cat.id);
                      setSubPage({ kind: 'catalog', categoryId: cat.id });
                    }}
                    className={`p-5 text-left border ${theme.borderClass} ${theme.surfaceBg} hover:opacity-90 transition flex flex-col justify-between min-h-[120px]`}
                  >
                    <div>
                      <p className={`${theme.headingFont} text-xl ${theme.textPrimary}`}>{cat.name}</p>
                      <p className={`text-xs mt-1 ${theme.textMuted} line-clamp-2`}>{cat.description}</p>
                    </div>
                    <p className={`text-[11px] font-mono-tabular mt-4 ${theme.textMuted}`}>{count} items →</p>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      );
    }

    if (section.type === 'editorial-story') {
      const storyImgCls = section.imagePosition === 'right' ? 'lg:order-2' : '';
      const storyCopyCls = section.imagePosition === 'right' ? 'lg:order-1' : '';
      return (
        <section key={section.id} style={secRootStyle} className={`${containerMaxClass} mx-auto px-6 py-16`}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div data-sf-media="" className={`lg:col-span-6 aspect-[4/3] overflow-hidden border ${theme.borderClass} ${storyImgCls}`}>
              <SafeImage
                src={section.imageUrl || products[1]?.images[0] || products[0]?.images[0]}
                alt={section.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className={`lg:col-span-6 space-y-4 ${storyCopyCls}`}>
              {renderSectionBadge(section)}
              {section.subtitle && (
                <p className={`text-xs uppercase tracking-[0.2em] ${hasCustomText ? '' : theme.textMuted}`} style={secMutedStyle}>{section.subtitle}</p>
              )}
              <h2 className={`${theme.headingFont} text-3xl lg:text-4xl ${hasCustomText ? '' : theme.textPrimary}`} style={secTextStyle}>{section.title}</h2>
              {renderSectionBody(section, paraAlignCls)}
              <div className={`pt-2 flex flex-wrap items-center gap-4 ${flexAlignCls}`}>
                {(section.ctaLabel || cmsPages[0]) && (
                  <button
                    type="button"
                    onClick={() =>
                      navigateSectionCta(section.ctaTarget || (cmsPages[0] ? `cms:${cmsPages[0].slug}` : 'catalog'), section.ctaLinkRef)
                    }
                    style={secTextStyle}
                    className={`text-xs uppercase tracking-[0.16em] inline-flex items-center gap-2 ${hasCustomText ? '' : theme.textPrimary} underline underline-offset-4`}
                  >
                    {section.ctaLabel || 'Read Story'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                {section.secondaryCtaLabel && (
                  <button
                    type="button"
                    onClick={() => navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)}
                    style={secTextStyle}
                    className={`px-4 py-2 text-xs border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} hover:opacity-80 ${btnRadius}`}
                  >
                    {section.secondaryCtaLabel}
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      );
    }

    if (section.type === 'testimonials') {
      const items = section.items?.length
        ? section.items
        : [
            {
              title: 'Architectural Quality',
              quote: 'Every piece arrived carefully crated and matches our client interior specifications down to the millimeter.',
              author: 'Freja Holm',
              role: 'Interior Architect, Copenhagen',
            },
            {
              title: 'Effortless Wholesale Ordering',
              quote: 'Quote conversion and Net-30 invoicing made outfitting our boutique hotel seamless.',
              author: 'David Chen',
              role: 'Procurement Lead, Meridian Studio',
            },
          ];
      const tCols = section.columns ?? (!previewThemeOverride ? effectiveThemeConfig?.gridColumns : undefined) ?? 2;
      return (
        <section key={section.id} style={secRootStyle} className={`border-t ${theme.borderClass} py-14`}>
          <div className={`${containerMaxClass} mx-auto px-6`}>
            {renderSectionBadge(section)}
            <h2 className={`${theme.headingFont} text-2xl lg:text-3xl ${hasCustomText ? '' : theme.textPrimary}`} style={secTextStyle}>{section.title}</h2>
            {section.subtitle && <p className={`text-sm mt-1.5 ${hasCustomText ? '' : theme.textMuted}`} style={secMutedStyle}>{section.subtitle}</p>}
            {renderSectionBody(section, `mt-2 max-w-2xl ${paraAlignCls}`)}
            <div className={`mt-8 grid text-left ${resolveGridCols(tCols)}`}>
              {items.map((it, idx) => (
                <blockquote key={idx} className={`p-6 border ${theme.borderClass} ${theme.surfaceBg}`}>
                  <p className={`text-sm leading-relaxed ${theme.textPrimary}`}>“{it.quote}”</p>
                  <footer className={`mt-4 text-xs ${theme.textMuted}`}>
                    {it.author} {it.role ? `· ${it.role}` : ''}
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        </section>
      );
    }

    if (section.type === 'promo-banner' || section.type === 'custom-notice') {
      const promoLayoutCls =
        align === 'center'
          ? `${containerMaxClass} mx-auto px-6 flex flex-col items-center text-center gap-4`
          : align === 'right'
            ? `${containerMaxClass} mx-auto px-6 flex flex-col items-end text-right gap-4`
            : `${containerMaxClass} mx-auto px-6 flex flex-wrap items-center justify-between gap-4`;
      return (
        <section key={section.id} style={secRootStyle} className={`border-y ${theme.borderClass} ${hasCustomBg ? '' : theme.surfaceBg} py-6`}>
          <div className={promoLayoutCls}>
            <div>
              {renderSectionBadge(section)}
              <p className={`${theme.headingFont} text-lg ${hasCustomText ? '' : theme.textPrimary}`} style={secTextStyle}>{section.title}</p>
              {section.subtitle && <p className={`text-xs ${hasCustomText ? '' : theme.textMuted} mt-0.5`} style={secMutedStyle}>{section.subtitle}</p>}
              {renderSectionBody(section, `mt-1.5 text-xs ${paraAlignCls}`)}
            </div>
            {(section.ctaLabel || section.secondaryCtaLabel) && (
              <div className={`flex flex-wrap gap-2 ${flexAlignCls}`}>
                {section.ctaLabel && (
                  <button
                    type="button"
                    onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                    style={{ backgroundColor: accentColor, color: accentFg }}
                    className={`px-4 py-2 text-xs font-medium ${btnRadius}`}
                  >
                    {section.ctaLabel}
                  </button>
                )}
                {section.secondaryCtaLabel && (
                  <button
                    type="button"
                    onClick={() => navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)}
                    style={secTextStyle}
                    className={`px-4 py-2 text-xs font-medium border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} ${btnRadius}`}
                  >
                    {section.secondaryCtaLabel}
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      );
    }

    if (section.type === 'newsletter') {
      const nlAlignCls =
        align === 'left'
          ? 'max-w-2xl mr-auto px-6 text-left space-y-3'
          : align === 'right'
            ? 'max-w-2xl ml-auto px-6 text-right space-y-3'
            : 'max-w-2xl mx-auto px-6 text-center space-y-3';
      const nlFormAlignCls = align === 'left' ? 'mr-auto' : align === 'right' ? 'ml-auto' : 'mx-auto';
      return (
        <section key={section.id} style={secRootStyle} className={`border-t ${theme.borderClass} py-14`}>
          <div className={nlAlignCls}>
            {renderSectionBadge(section)}
            <h2 className={`${theme.headingFont} text-2xl lg:text-3xl ${hasCustomText ? '' : theme.textPrimary}`} style={secTextStyle}>{section.title}</h2>
            {section.subtitle && <p className={`text-sm ${hasCustomText ? '' : theme.textMuted}`} style={secMutedStyle}>{section.subtitle}</p>}
            {renderSectionBody(section, paraAlignCls)}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newsletterEmail.includes('@')) return;
                pushToast('success', `Subscribed ${newsletterEmail} to ${store.name} dispatches.`);
                setNewsletterEmail('');
              }}
              className={`pt-2 flex flex-col sm:flex-row gap-2 max-w-md ${nlFormAlignCls}`}
            >
              <input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="you@studio.com"
                className={`flex-1 px-3.5 py-2.5 text-sm border ${theme.borderClass} ${theme.surfaceBg} ${theme.textPrimary} ${btnRadius}`}
              />
              <button
                type="submit"
                style={{ backgroundColor: primaryColor, color: primaryFg }}
                className={`px-5 py-2.5 text-xs font-medium uppercase tracking-wider ${btnRadius}`}
              >
                {section.ctaLabel || 'Subscribe'}
              </button>
            </form>
          </div>
        </section>
      );
    }

    if (section.type === 'finder-bar') {
      return (
        <section key={section.id} style={secRootStyle} className={`${containerMaxClass} mx-auto px-6 py-8`}>
          {(section.badgeText || section.title || section.subtitle || section.body) && (
            <div className="mb-4 space-y-1">
              {renderSectionBadge(section)}
              {section.title && <h2 className={`${theme.headingFont} text-xl lg:text-2xl ${hasCustomText ? '' : theme.textPrimary}`} style={secTextStyle}>{section.title}</h2>}
              {section.subtitle && <p className={`text-sm ${hasCustomText ? '' : theme.textMuted}`} style={secMutedStyle}>{section.subtitle}</p>}
              {renderSectionBody(section, paraAlignCls)}
            </div>
          )}
          <CompatibilityFinderBar
            industryConfig={industryConfig}
            compatFilter={compatFilter}
            onChangeCompatFilter={(next) => {
              setCompatFilter(next);
              if (next.make || next.model || next.year) setSubPage({ kind: 'catalog' });
            }}
            compatOptions={compatOptions}
            borderClass={theme.borderClass}
            accentColor={accentColor}
            btnRadius={btnRadius}
          />
        </section>
      );
    }

    if (section.type === 'gallery') {
      const effectiveCols = section.columns ?? (!previewThemeOverride ? effectiveThemeConfig?.gridColumns : undefined) ?? 3;
      const galleryItems: Array<{
        title: string;
        subtitle?: string;
        image?: string;
        target?: string;
        linkRef?: LinkTargetRef;
        productId?: string;
      }> = section.items?.length
        ? section.items.map((it) => ({
            title: it.title,
            subtitle: it.subtitle || it.quote,
            image: it.image,
            target: it.target,
            linkRef: it.linkRef,
          }))
        : products.slice(0, effectiveCols * 2).map((p) => ({
            title: p.title,
            subtitle: formatMoney(p.price),
            image: p.images[0],
            productId: p.id,
          }));
      return (
        <section key={section.id} style={secRootStyle} className={`${containerMaxClass} mx-auto px-6 py-12 border-t ${theme.borderClass}`}>
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              {renderSectionBadge(section)}
              <h2 className={`${theme.headingFont} text-2xl lg:text-3xl ${hasCustomText ? '' : theme.textPrimary}`} style={secTextStyle}>{section.title}</h2>
              {section.subtitle && <p className={`text-sm mt-1 ${hasCustomText ? '' : theme.textMuted}`} style={secMutedStyle}>{section.subtitle}</p>}
              {renderSectionBody(section, `mt-2 max-w-2xl ${paraAlignCls}`)}
            </div>
            {(section.ctaLabel || section.secondaryCtaLabel) && (
              <div className={`flex flex-wrap gap-2 ${flexAlignCls}`}>
                {section.ctaLabel && (
                  <button
                    type="button"
                    onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                    style={{ backgroundColor: accentColor, color: accentFg }}
                    className={`px-4 py-2 text-xs font-semibold ${btnRadius}`}
                  >
                    {section.ctaLabel}
                  </button>
                )}
                {section.secondaryCtaLabel && (
                  <button
                    type="button"
                    onClick={() => navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)}
                    style={secTextStyle}
                    className={`px-4 py-2 text-xs font-semibold border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} ${btnRadius}`}
                  >
                    {section.secondaryCtaLabel}
                  </button>
                )}
              </div>
            )}
          </div>
          <div className={`grid text-left ${resolveGridCols(effectiveCols)}`}>
            {galleryItems.map((item, idx) => {
              const linkedProd = item.productId ? products.find((p) => p.id === item.productId) : products[idx];
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    if (item.target || item.linkRef) {
                      navigateSectionCta(item.target, item.linkRef);
                    } else if (linkedProd) {
                      openProduct(linkedProd);
                    }
                  }}
                  className={`group text-left border ${theme.borderClass} ${theme.surfaceBg} overflow-hidden flex flex-col hover:opacity-95 transition ${btnRadius}`}
                >
                  <div className="aspect-[4/3] w-full overflow-hidden">
                    <SafeImage
                      src={item.image || section.imageUrl || linkedProd?.images[0]}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <div className="p-3.5">
                    <p className={`${theme.headingFont} text-sm font-semibold ${theme.textPrimary} line-clamp-1`}>{item.title}</p>
                    {item.subtitle && (
                      <p className={`text-xs mt-1 ${theme.textMuted} line-clamp-2`}>{item.subtitle}</p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      );
    }

    if (section.type === 'shop-the-look' || section.type === 'maker-provenance' || section.type === 'specs-spotlight' || section.type === 'comparison-matrix') {
      const effectiveCols = section.columns ?? (!previewThemeOverride ? effectiveThemeConfig?.gridColumns : undefined) ?? 3;
      const spotlightProds = products.slice(0, effectiveCols);
      return (
        <section key={section.id} style={secRootStyle} className={`${containerMaxClass} mx-auto px-6 py-12 border-t ${theme.borderClass}`}>
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              {renderSectionBadge(section)}
              <h2 className={`${theme.headingFont} text-2xl lg:text-3xl ${hasCustomText ? '' : theme.textPrimary}`} style={secTextStyle}>{section.title}</h2>
              {section.subtitle && <p className={`text-sm mt-1 ${hasCustomText ? '' : theme.textMuted}`} style={secMutedStyle}>{section.subtitle}</p>}
              {renderSectionBody(section, `mt-2 max-w-2xl ${paraAlignCls}`)}
            </div>
            {(section.ctaLabel || section.secondaryCtaLabel) && (
              <div className={`flex flex-wrap gap-2 ${flexAlignCls}`}>
                {section.ctaLabel && (
                  <button
                    type="button"
                    onClick={() => navigateSectionCta(section.ctaTarget, section.ctaLinkRef)}
                    style={secTextStyle}
                    className={`px-4 py-2 text-xs font-semibold border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} ${btnRadius}`}
                  >
                    {section.ctaLabel}
                  </button>
                )}
                {section.secondaryCtaLabel && (
                  <button
                    type="button"
                    onClick={() => navigateSectionCta(section.secondaryCtaTarget, section.secondaryCtaLinkRef)}
                    style={secTextStyle}
                    className={`px-4 py-2 text-xs font-semibold border ${theme.borderClass} ${hasCustomText ? '' : theme.textPrimary} ${btnRadius}`}
                  >
                    {section.secondaryCtaLabel}
                  </button>
                )}
              </div>
            )}
          </div>
          {section.type === 'comparison-matrix' ? (
            <div className="overflow-x-auto border border-current/10 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-black/[0.03] dark:bg-white/[0.03] border-b border-current/10">
                  <tr>
                    <th className="p-3 text-left">Specification</th>
                    {spotlightProds.map((p) => (
                      <th key={p.id} className="p-3 text-left font-semibold">
                        <button type="button" onClick={() => openProduct(p)} className="hover:underline">{p.title}</button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-current/10">
                  <tr>
                    <td className={`p-3 ${theme.textMuted}`}>Price</td>
                    {spotlightProds.map((p) => (
                      <td key={p.id} className="p-3 font-mono-tabular font-semibold">{formatMoney(p.price)}</td>
                    ))}
                  </tr>
                  {(industryConfig?.attributeDefinitions ?? []).filter((a) => a.enabled && a.showOnPdp).slice(0, 6).map((attr) => (
                    <tr key={attr.key}>
                      <td className={`p-3 ${theme.textMuted}`}>{attr.label}</td>
                      {spotlightProds.map((p) => (
                        <td key={p.id} className="p-3 font-mono-tabular">{p.attributes?.[attr.key] || '—'}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className={`grid text-left ${resolveGridCols(effectiveCols)}`}>{spotlightProds.map((p, idx) => renderProductCard(p, idx))}</div>
          )}
        </section>
      );
    }

    if (section.type === 'faq-accordion') {
      return (
        <section key={section.id} style={secRootStyle} className={`${containerMaxClass} mx-auto px-6 py-12 border-t ${theme.borderClass}`}>
          {renderSectionBadge(section)}
          <h2 className={`${theme.headingFont} text-2xl mb-2 ${hasCustomText ? '' : theme.textPrimary}`} style={secTextStyle}>{section.title}</h2>
          {section.subtitle && <p className={`text-sm mb-3 ${hasCustomText ? '' : theme.textMuted}`} style={secMutedStyle}>{section.subtitle}</p>}
          {renderSectionBody(section, `mb-5 max-w-2xl ${paraAlignCls}`)}
          <div className="space-y-2.5 text-left">
            {(section.items ?? []).map((it, idx) => (
              <details key={idx} className={`p-4 border ${theme.borderClass} ${theme.surfaceBg} ${btnRadius}`}>
                <summary className="text-sm font-semibold cursor-pointer">{it.title}</summary>
                <p className={`text-xs mt-2 leading-relaxed ${theme.textMuted}`}>{it.quote || it.subtitle || section.body}</p>
              </details>
            ))}
          </div>
        </section>
      );
    }

    if (section.type === 'rich-html') {
      return (
        <section key={section.id} style={secRootStyle} className={`${containerMaxClass} mx-auto px-6 py-10`}>
          {renderSectionBadge(section)}
          {section.title && <h2 className={`${theme.headingFont} text-2xl mb-2 ${hasCustomText ? '' : theme.textPrimary}`} style={secTextStyle}>{section.title}</h2>}
          {section.subtitle && <p className={`text-sm mb-3 ${hasCustomText ? '' : theme.textMuted}`} style={secMutedStyle}>{section.subtitle}</p>}
          <div
            className={`prose prose-sm max-w-none ${hasCustomText ? '' : theme.textMuted}`}
            style={secMutedStyle}
            dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(section.htmlContent || section.body || '') }}
          />
        </section>
      );
    }

    return null;
  };

  const activeProduct =
    subPage.kind === 'product' ? products.find((p) => p.id === subPage.productId) ?? products[0] : null;
  const activeVariant =
    activeProduct && selectedVariantId ? activeProduct.variants.find((v) => v.id === selectedVariantId) : activeProduct?.variants[0];
  const activeCmsPage = subPage.kind === 'cms' ? cmsPages.find((p) => p.slug === subPage.slug) ?? cmsPages[0] : null;

  const bgColor = previewThemeOverride ? theme.bgHex : effectiveThemeConfig.backgroundColor || theme.bgHex;
  const surfaceColor = previewThemeOverride ? theme.surfaceHex : effectiveThemeConfig.surfaceColor || theme.surfaceHex;
  const textColor = previewThemeOverride ? theme.textHex : effectiveThemeConfig.textColor || theme.textHex;
  const isEditing = Boolean(embeddedPreview && visualEditMode);
  const brandLabel = effectiveThemeConfig.logoText || store.name;
  const baseFontSizePx = effectiveThemeConfig.fontSizeScale === 'sm' ? 14 : effectiveThemeConfig.fontSizeScale === 'lg' ? 18 : 16;

  const placedHeaderPages = cmsPages.filter((p) => p.placements?.includes('header'));
  const placedFooterShop = cmsPages.filter((p) => p.placements?.includes('footer_shop'));
  const placedFooterCompany = cmsPages.filter((p) => p.placements?.includes('footer_company'));
  const placedFooterSupport = cmsPages.filter((p) => p.placements?.includes('footer_support'));
  const placedAnnouncementPage = cmsPages.find((p) => p.placements?.includes('announcement'));
  const placedCheckoutNotices = cmsPages.filter((p) => p.placements?.includes('checkout_notice'));

  const defaultHeaderLinks: StorefrontNavLink[] = [
    { id: 'hdr_shop', label: strings.shop, target: 'catalog', linkRef: { type: 'system', refId: 'catalog', label: strings.shop }, visible: true },
    ...(placedHeaderPages.length > 0 ? placedHeaderPages : cmsPages.slice(0, 2)).map((pg) => ({
      id: `hdr_cms_${pg.id}`,
      label: pg.title,
      target: `cms:${pg.slug}`,
      linkRef: { type: 'cms_page' as const, refId: pg.id, slug: pg.slug, label: pg.title },
      visible: true,
    })),
    { id: 'hdr_account', label: strings.account, target: 'account', linkRef: { type: 'system', refId: 'account', label: strings.account }, visible: true },
  ];
  const activeHeaderLinks = (
    effectiveThemeConfig.headerLinks && effectiveThemeConfig.headerLinks.length > 0
      ? [
          ...effectiveThemeConfig.headerLinks,
          ...placedHeaderPages
            .filter((pg) => !effectiveThemeConfig.headerLinks!.some((l) => l.linkRef?.refId === pg.id || l.target === `cms:${pg.slug}`))
            .map((pg) => ({
              id: `hdr_placed_${pg.id}`,
              label: pg.title,
              target: `cms:${pg.slug}`,
              linkRef: { type: 'cms_page' as const, refId: pg.id, slug: pg.slug, label: pg.title },
              visible: true,
            })),
        ]
      : defaultHeaderLinks
  ).filter((l) => l.visible || isEditing);

  const defaultFooterLinks: StorefrontNavLink[] = [
    { id: 'ftr_shop', label: strings.shop, target: 'catalog', linkRef: { type: 'system', refId: 'catalog' }, visible: true, column: 'shop' },
    ...placedFooterShop.map((pg) => ({ id: `ftr_shop_${pg.id}`, label: pg.title, target: `cms:${pg.slug}`, linkRef: { type: 'cms_page' as const, refId: pg.id, slug: pg.slug }, visible: true, column: 'shop' as const })),
    ...(placedFooterCompany.length > 0 ? placedFooterCompany : cmsPages).map((pg) => ({
      id: `ftr_cms_${pg.id}`,
      label: pg.title,
      target: `cms:${pg.slug}`,
      linkRef: { type: 'cms_page' as const, refId: pg.id, slug: pg.slug },
      visible: true,
      column: 'company' as const,
    })),
    ...placedFooterSupport.map((pg) => ({ id: `ftr_sup_${pg.id}`, label: pg.title, target: `cms:${pg.slug}`, linkRef: { type: 'cms_page' as const, refId: pg.id, slug: pg.slug }, visible: true, column: 'support' as const })),
    { id: 'ftr_account', label: 'Order Tracking & B2B Quotes', target: 'account', linkRef: { type: 'system', refId: 'account' }, visible: true, column: 'support' },
  ];
  const activeFooterLinks = (
    effectiveThemeConfig.footerLinks && effectiveThemeConfig.footerLinks.length > 0
      ? effectiveThemeConfig.footerLinks
      : defaultFooterLinks
  ).filter((l) => l.visible || isEditing);

  const navigateLinkTarget = (target: string, linkRef?: LinkTargetRef) => {
    if (isEditing) return;
    const route = resolveStorefrontLink(target, linkRef, { cmsPages, categories, products });
    applyResolvedRoute(route);
  };

  return (
    <div
      data-ui-lib={effectiveUiLibrary}
      data-theme-id={effectiveThemeId}
      data-page-arch={effectiveThemeConfig.pageArchitectureOverride || themeArchitecture.pageArchitecture}
      data-theme-mode={theme.isDark ? 'dark' : 'light'}
      data-heading-scale={effectiveThemeConfig.headingSizeScale || 'md'}
      style={
        {
          '--sf-primary': primaryColor,
          '--sf-primary-fg': primaryFg,
          '--sf-accent': accentColor,
          '--sf-accent-fg': accentFg,
          '--sf-bg': bgColor,
          '--sf-surface': surfaceColor,
          '--sf-text': textColor,
          backgroundColor: bgColor,
          color: textColor,
          fontSize: `${baseFontSizePx}px`,
          colorScheme: theme.isDark ? 'dark' : 'light',
        } as React.CSSProperties
      }
      className={`storevize-storefront-root min-h-screen ${theme.pageBg} ${theme.textPrimary} ${theme.bodyFont} flex flex-col`}
    >
      {effectiveThemeConfig.headingSizeScale && effectiveThemeConfig.headingSizeScale !== 'md' && (
        <style>{`
          .storevize-storefront-root[data-heading-scale="sm"] h1 { font-size: clamp(1.75rem, 3.1vw, 2.75rem) !important; }
          .storevize-storefront-root[data-heading-scale="sm"] h2 { font-size: clamp(1.25rem, 2.1vw, 1.75rem) !important; }
          .storevize-storefront-root[data-heading-scale="lg"] h1 { font-size: clamp(2.5rem, 4.8vw, 4.25rem) !important; }
          .storevize-storefront-root[data-heading-scale="lg"] h2 { font-size: clamp(1.75rem, 3vw, 2.65rem) !important; }
        `}</style>
      )}
      {/* Optional Announcement Bar */}
      {(effectiveThemeConfig.showAnnouncement || isEditing) && (previewThemeOverride ? theme.announcementText : effectiveThemeConfig.announcementText || isEditing) && (
        <div
          onClick={(e) => {
            if (!isEditing) return;
            e.stopPropagation();
            onSelectElement?.({ kind: 'announcement' });
          }}
          style={{
            backgroundColor: effectiveThemeConfig.announcementBgColor || primaryColor,
            color: effectiveThemeConfig.announcementTextColor || primaryFg,
          }}
          className={`text-center text-xs py-2 px-4 tracking-wide relative ${
            isEditing ? 'cursor-pointer hover:outline hover:outline-2 hover:outline-blue-400' : ''
          } ${isEditing && selectedElement?.kind === 'announcement' ? 'outline outline-2 outline-blue-500' : ''} ${
            !effectiveThemeConfig.showAnnouncement && isEditing ? 'opacity-50 line-through' : ''
          }`}
        >
          <span
            contentEditable={isEditing}
            suppressContentEditableWarning
            onBlur={(e) => {
              if (!isEditing) return;
              const txt = e.currentTarget.textContent?.trim() || '';
              if (txt !== effectiveThemeConfig.announcementText) {
                onUpdateDraftConfig?.({ announcementText: txt });
              }
            }}
            className={isEditing ? 'outline-none focus:bg-white/10 px-1 rounded' : ''}
          >
            {previewThemeOverride
              ? theme.announcementText
              : effectiveThemeConfig.announcementText || (isEditing ? 'Click to add announcement text…' : '')}
          </span>
        </div>
      )}

      {/* Strict 3-Zone Storefront Header (differentiated across centered / split / compact) */}
      <header
        data-sf-header=""
        data-theme-id={effectiveThemeId}
        data-ui-lib={effectiveUiLibrary}
        data-hero-layout={theme.heroLayout}
        data-card-variant={theme.cardVariant}
        data-header-style={activeHeaderStyle}
        onClick={(e) => {
          if (!isEditing) return;
          e.stopPropagation();
          onSelectElement?.({ kind: 'header' });
        }}
        style={{
          backgroundColor: effectiveThemeConfig.headerBgColor || undefined,
          color: effectiveThemeConfig.headerTextColor || undefined,
        }}
        className={`${effectiveThemeConfig?.headerSticky === false ? 'relative' : 'sticky top-0'} z-30 border-b ${theme.borderClass} ${
          effectiveThemeConfig.headerBgColor ? '' : `${theme.pageBg}/95 backdrop-blur-sm`
        } ${isEditing ? 'cursor-pointer' : ''} ${
          isEditing && selectedElement?.kind === 'header' ? 'outline outline-2 outline-blue-500' : ''
        }`}
      >
        <div
          className={`${containerMaxClass} mx-auto px-6 ${
            activeHeaderStyle === 'compact' ? 'h-14' : 'h-16'
          } flex items-center justify-between gap-4`}
        >
          {/* Zone 1: Brand */}
          <button
            type="button"
            onClick={(e) => {
              if (isEditing) {
                e.stopPropagation();
                onSelectElement?.({ kind: 'header' });
                return;
              }
              setSubPage({ kind: 'home' });
            }}
            className={`${theme.headingFont} ${
              activeHeaderStyle === 'compact' ? 'text-lg lg:text-xl font-bold' : 'text-xl lg:text-2xl'
            } tracking-tight ${effectiveThemeConfig.headerTextColor ? '' : theme.textPrimary} shrink-0 whitespace-nowrap inline-flex items-center gap-2 ${
              activeHeaderStyle === 'centered' ? 'md:order-2' : ''
            }`}
          >
            {effectiveThemeConfig?.logoImageUrl ? (
              <img
                src={effectiveThemeConfig.logoImageUrl}
                alt={brandLabel}
                className="h-8 w-auto max-w-[160px] object-contain"
              />
            ) : (
              <span
                contentEditable={isEditing}
                suppressContentEditableWarning
                onBlur={(e) => {
                  if (!isEditing) return;
                  const next = e.currentTarget.textContent?.trim() || store.name;
                  if (next !== brandLabel) onUpdateDraftConfig?.({ logoText: next });
                }}
                className={isEditing ? 'outline-none focus:ring-1 focus:ring-blue-500 px-1 rounded' : ''}
              >
                {brandLabel}
              </span>
            )}
          </button>

          {/* Zone 2: Primary Navigation (customizable + drag-and-drop in visual edit mode) */}
          <nav
            className={`hidden md:flex items-center gap-6 text-xs uppercase tracking-[0.14em] ${
              activeHeaderStyle === 'centered' ? 'md:order-1' : ''
            }`}
          >
            {activeHeaderLinks.map((lnk, idx) => {
              const cls = `hover:opacity-75 ${effectiveThemeConfig.headerTextColor ? '' : theme.textMuted} ${
                isEditing ? 'px-1.5 py-0.5 rounded border border-dashed border-transparent hover:border-blue-400 cursor-grab' : ''
              } ${isEditing && selectedElement?.kind === 'headerLink' && selectedElement.id === lnk.id ? 'border-blue-500 bg-blue-500/10' : ''} ${
                !lnk.visible && isEditing ? 'opacity-40 line-through' : ''
              }`;
              if (isEditing) {
                return (
                  <div
                    key={lnk.id}
                    role="button"
                    tabIndex={0}
                    draggable
                    onDragStart={(e) => {
                      e.stopPropagation();
                      e.dataTransfer.setData('text/plain', `hdr:${idx}`);
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const payload = e.dataTransfer.getData('text/plain');
                      if (payload.startsWith('hdr:')) {
                        const fromIdx = Number(payload.slice(4));
                        if (!Number.isNaN(fromIdx) && fromIdx !== idx) {
                          if (!effectiveThemeConfig.headerLinks?.length) {
                            const next = [...defaultHeaderLinks];
                            const [moved] = next.splice(fromIdx, 1);
                            next.splice(idx, 0, moved);
                            onUpdateDraftConfig?.({ headerLinks: next });
                          } else {
                            onReorderHeaderLinks?.(fromIdx, idx);
                          }
                        }
                      }
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectElement?.({ kind: 'headerLink', id: lnk.id });
                    }}
                    className={cls}
                  >
                    <span
                      contentEditable
                      suppressContentEditableWarning
                      onBlur={(e) => {
                        const txt = e.currentTarget.textContent?.trim() || lnk.label;
                        if (txt !== lnk.label) {
                          const base = effectiveThemeConfig.headerLinks?.length ? effectiveThemeConfig.headerLinks : defaultHeaderLinks;
                          onUpdateDraftConfig?.({
                            headerLinks: base.map((item) => (item.id === lnk.id ? { ...item, label: txt } : item)),
                          });
                        }
                      }}
                      className="outline-none"
                    >
                      {lnk.label}
                    </span>
                  </div>
                );
              }
              return (
                <button key={lnk.id} type="button" onClick={() => navigateLinkTarget(lnk.target, lnk.linkRef)} className={cls}>
                  {lnk.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Search / Locale / Currency + Bag CTA */}
          <div className={`flex items-center gap-3 ${activeHeaderStyle === 'centered' ? 'md:order-3' : ''}`}>
            {effectiveThemeConfig?.headerShowSearch !== false && (
              <button
                type="button"
                aria-label="Search catalog"
                onClick={(e) => {
                  if (isEditing) {
                    e.stopPropagation();
                    onSelectElement?.({ kind: 'header' });
                    return;
                  }
                  setSubPage({ kind: 'catalog' });
                }}
                className={`p-1.5 hover:opacity-75 ${effectiveThemeConfig.headerTextColor ? '' : theme.textPrimary}`}
              >
                <Search className="w-4 h-4" />
              </button>
            )}
            <RegionSelectorPopover
              store={store}
              country={shipCountry}
              locale={locale}
              currency={activeCurrency.code}
              themeStyle={{
                surfaceBg: theme.surfaceBg,
                pageBg: theme.pageBg,
                borderClass: theme.borderClass,
                textPrimary: theme.textPrimary,
                textMuted: theme.textMuted,
                isDark: theme.isDark,
                primaryColor,
                primaryFg,
                btnRadius,
                uiLibrary: effectiveUiLibrary,
                headerTextColor: effectiveThemeConfig.headerTextColor,
              }}
              onSave={(next) => {
                if (typeof localStorage !== 'undefined') {
                  localStorage.setItem('storevize_country', next.country);
                  localStorage.setItem('storevize_locale', next.locale);
                  localStorage.setItem('storevize_currency', next.currency);
                }
                setShipCountry(next.country);
                setLocale(next.locale);
                setCurrencyCode(next.currency);
                setCheckoutForm((f) => ({
                  ...f,
                  country: next.country,
                }));
              }}
            />
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label="Open shopping bag"
              style={effectiveThemeConfig.headerTextColor ? { color: effectiveThemeConfig.headerTextColor } : undefined}
              className={`inline-flex items-center gap-2 px-3 py-1.5 border ${theme.borderClass} text-xs font-medium leading-none ${
                effectiveThemeConfig.headerTextColor ? '' : theme.textPrimary
              } hover:opacity-80 ${btnRadius}`}
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="font-mono-tabular">{cartCount}</span>
            </button>
            {shopperSignedIn ? (
              <div ref={shopperMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setShopperMenuOpen((v) => !v)}
                  aria-label="Shopper account menu"
                  aria-expanded={shopperMenuOpen}
                  style={effectiveThemeConfig.headerTextColor ? { color: effectiveThemeConfig.headerTextColor } : undefined}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 border ${theme.borderClass} text-xs font-medium leading-none ${
                    effectiveThemeConfig.headerTextColor ? '' : theme.textPrimary
                  } hover:opacity-80 ${btnRadius}`}
                >
                  <User className="w-4 h-4" />
                  <ChevronDown className="w-3 h-3 opacity-60" />
                </button>
                {shopperMenuOpen && (
                  <div
                    className={`absolute right-0 mt-2 w-48 ${theme.surfaceBg} ${theme.textPrimary} border ${theme.borderClass} shadow-xl py-1.5 z-50 ${btnRadius}`}
                    role="menu"
                  >
                    {(
                      [
                        ['orders', 'Orders', Package],
                        ['tracking', 'Tracking', Truck],
                        ['wishlist', 'Wishlist', Heart],
                        ['addresses', 'Addresses', MapPin],
                      ] as const
                    ).map(([tabId, label, Icon]) => (
                      <button
                        key={tabId}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setAccountRequestedTab(tabId);
                          setAccountRequestedTabSeq((s) => s + 1);
                          setSubPage({ kind: 'account' });
                          setShopperMenuOpen(false);
                        }}
                        className={`w-full px-3.5 py-2 text-xs font-medium flex items-center gap-2.5 text-left ${
                          theme.isDark ? 'hover:bg-white/10' : 'hover:bg-black/5'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 opacity-75" />
                        <span>{label}</span>
                      </button>
                    ))}
                    <div className={`my-1 border-t ${theme.borderClass}`} />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        try {
                          window.localStorage.removeItem(shopperTokenKey);
                        } catch {
                          // ignore
                        }
                        setShopperSignedIn(false);
                        setShopperMenuOpen(false);
                        setAccountAuthSyncKey((k) => k + 1);
                      }}
                      className={`w-full px-3.5 py-2 text-xs font-medium flex items-center gap-2.5 text-left text-red-500 ${
                        theme.isDark ? 'hover:bg-white/10' : 'hover:bg-black/5'
                      }`}
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Log Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSubPage({ kind: 'account' })}
                aria-label="Sign in or manage shopper account"
                style={effectiveThemeConfig.headerTextColor ? { color: effectiveThemeConfig.headerTextColor } : undefined}
                className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 border ${theme.borderClass} text-xs font-medium leading-none whitespace-nowrap ${
                  effectiveThemeConfig.headerTextColor ? '' : theme.textPrimary
                } hover:opacity-80 ${btnRadius}`}
              >
                <User className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
        {/* Mobile Storefront Navigation Rail */}
        <nav className={`md:hidden border-t ${theme.borderClass} px-4 py-2 flex items-center gap-4 overflow-x-auto text-[11px] uppercase tracking-[0.14em]`}>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSubPage({ kind: 'catalog' });
            }}
            className={`shrink-0 ${subPage.kind === 'catalog' ? 'underline underline-offset-4 font-semibold' : theme.textMuted}`}
          >
            {strings.shop}
          </button>
          {cmsPages.slice(0, 2).map((pg) => (
            <button
              key={pg.id}
              type="button"
              onClick={() => setSubPage({ kind: 'cms', slug: pg.slug })}
              className={`shrink-0 ${subPage.kind === 'cms' && subPage.slug === pg.slug ? 'underline underline-offset-4 font-semibold' : theme.textMuted}`}
            >
              {pg.title}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSubPage({ kind: 'account' })}
            className={`shrink-0 ${subPage.kind === 'account' ? 'underline underline-offset-4 font-semibold' : theme.textMuted}`}
          >
            {strings.account}
          </button>
        </nav>
      </header>

      {/* Main Content */}
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {/* HOME PAGE — Driven by Visual Page Builder Sections */}
        {subPage.kind === 'home' &&
          effectiveThemeConfig.sections.map((sec, secIdx) => {
            if (!sec.visible && !isEditing) return null;
            const globalSpacingPad =
              effectiveThemeConfig.sectionSpacing === 'compact'
                ? 'py-0'
                : effectiveThemeConfig.sectionSpacing === 'spacious'
                  ? 'py-8'
                  : 'py-2';
            const padMap: Record<string, string> = {
              none: 'py-0 [&>section]:!py-2',
              sm: 'py-2 [&>section]:!py-6',
              md: globalSpacingPad,
              lg: 'py-6 [&>section]:!py-16',
              xl: 'py-10 [&>section]:!py-24',
            };
            const layoutVariantCls =
              sec.layoutVariant === 'compact'
                ? '[&>section]:!py-6'
                : sec.layoutVariant === 'spacious'
                  ? '[&>section]:!py-20'
                  : sec.layoutVariant === 'full-bleed'
                    ? '[&>section]:!max-w-none [&>section]:!px-4'
                    : '';
            const alignClass =
              sec.alignment === 'center'
                ? 'text-center'
                : sec.alignment === 'right'
                  ? 'text-right'
                  : sec.alignment === 'left'
                    ? 'text-left'
                    : '';
            const isSelected = isEditing && selectedElement?.kind === 'section' && selectedElement.id === sec.id;
            const isHiddenOnViewport = embeddedPreview && sec.visibility?.[previewViewport] === false;
            if (!isEditing && isHiddenOnViewport) return null;
            const isGridSection =
              sec.type === 'featured-products' ||
              sec.type === 'collection-grid' ||
              sec.type === 'testimonials' ||
              sec.type === 'gallery' ||
              sec.type === 'shop-the-look' ||
              sec.type === 'maker-provenance' ||
              sec.type === 'specs-spotlight' ||
              sec.type === 'comparison-matrix';
            return (
              <div key={sec.id}>
                {isEditing && onInsertSection && (
                  <div className="relative h-3 group/ins flex items-center justify-center z-10">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInsertMenuAt(insertMenuAt === secIdx ? null : secIdx);
                      }}
                      className="opacity-0 group-hover/ins:opacity-100 focus:opacity-100 transition-opacity px-2.5 py-0.5 rounded-full bg-[#1875F0] text-white text-[10px] font-semibold shadow flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Add Section
                    </button>
                    {insertMenuAt === secIdx && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute top-4 z-30 bg-slate-900 text-white rounded-lg shadow-xl border border-slate-700 p-2 flex flex-wrap gap-1 max-w-md"
                      >
                        {(
                          [
                            ['hero', 'Hero'],
                            ['featured-products', 'Products'],
                            ['collection-grid', 'Collections'],
                            ['editorial-story', 'Story'],
                            ['gallery', 'Gallery'],
                            ['testimonials', 'Testimonials'],
                            ['promo-banner', 'Promo'],
                            ['finder-bar', 'Finder'],
                            ['shop-the-look', 'Lookbook'],
                            ['specs-spotlight', 'Specs'],
                            ['comparison-matrix', 'Compare'],
                            ['faq-accordion', 'FAQ'],
                            ['rich-html', 'Rich HTML'],
                            ['newsletter', 'Newsletter'],
                            ['custom-notice', 'Notice'],
                          ] as [PageSection['type'], string][]
                        ).map(([t, lbl]) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => {
                              onInsertSection(secIdx, t);
                              setInsertMenuAt(null);
                            }}
                            className="px-2 py-1 rounded bg-slate-800 hover:bg-[#1875F0] text-[11px] font-medium"
                          >
                            + {lbl}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <div
                  data-section-id={sec.id}
                  data-section-align={sec.alignment || 'left'}
                  draggable={isEditing}
                  onDragStart={(e) => {
                    if (!isEditing) return;
                    e.dataTransfer.setData('text/plain', `sec:${secIdx}`);
                  }}
                  onDragOver={(e) => {
                    if (!isEditing) return;
                    e.preventDefault();
                    if (dragOverSecId !== sec.id) setDragOverSecId(sec.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverSecId === sec.id) setDragOverSecId(null);
                  }}
                  onDrop={(e) => {
                    if (!isEditing) return;
                    e.preventDefault();
                    setDragOverSecId(null);
                    const payload = e.dataTransfer.getData('text/plain');
                    if (payload.startsWith('sec:')) {
                      const fromIdx = Number(payload.slice(4));
                      if (!Number.isNaN(fromIdx) && fromIdx !== secIdx) onReorderSections?.(fromIdx, secIdx);
                    }
                  }}
                  onClick={(e) => {
                    if (!isEditing) return;
                    e.stopPropagation();
                    onSelectElement?.({ kind: 'section', id: sec.id });
                  }}
                  onDoubleClick={(e) => {
                    if (!isEditing) return;
                    e.stopPropagation();
                    onSelectElement?.({ kind: 'section', id: sec.id });
                    setInlineEditSecId((cur) => (cur === sec.id ? null : sec.id));
                  }}
                  style={{
                    backgroundColor: sec.backgroundColor || undefined,
                    color: sec.textColor || undefined,
                  }}
                  className={`${padMap[sec.paddingY || 'md'] || ''} ${layoutVariantCls} ${alignClass} relative group/sec ${
                    isEditing ? 'cursor-pointer hover:outline hover:outline-2 hover:outline-blue-400/80' : ''
                  } ${isSelected ? 'outline outline-2 outline-blue-500' : ''} ${
                    isEditing && dragOverSecId === sec.id ? 'border-t-4 border-t-blue-500 bg-blue-500/5' : ''
                  } ${(!sec.visible || isHiddenOnViewport) && isEditing ? 'opacity-45 grayscale-[35%]' : ''}`}
                >
                  {isEditing && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className={`absolute top-2 right-3 z-20 flex flex-wrap items-center gap-1 rounded-md bg-slate-900/95 text-white px-2 py-1 text-[11px] shadow-md transition-opacity ${
                        isSelected ? 'opacity-100' : 'opacity-0 group-hover/sec:opacity-100'
                      }`}
                    >
                      <span className="font-mono-tabular text-blue-300 mr-1">{sec.type}</span>
                      {!sec.visible && <span className="text-amber-300 mr-1">(Hidden)</span>}
                      {sec.visible && isHiddenOnViewport && (
                        <span className="text-amber-300 mr-1">(Hidden on {previewViewport})</span>
                      )}
                      <span className="inline-flex items-center border-l border-slate-700 pl-1 gap-0.5">
                        {(
                          [
                            ['left', AlignLeft, 'Align Left'],
                            ['center', AlignCenter, 'Align Center'],
                            ['right', AlignRight, 'Align Right'],
                          ] as const
                        ).map(([al, Icon, title]) => (
                          <button
                            key={al}
                            type="button"
                            onClick={() => onUpdateSection?.(sec.id, { alignment: al })}
                            className={`p-0.5 rounded ${(sec.alignment || 'left') === al ? 'bg-blue-600 text-white' : 'hover:text-blue-300'}`}
                            title={title}
                          >
                            <Icon className="w-3 h-3" />
                          </button>
                        ))}
                      </span>
                      {isGridSection && (
                        <span className="inline-flex items-center border-l border-slate-700 pl-1 gap-0.5">
                          {([2, 3, 4] as const).map((cols) => (
                            <button
                              key={cols}
                              type="button"
                              onClick={() => onUpdateSection?.(sec.id, { columns: cols })}
                              className={`px-1 rounded font-mono-tabular ${
                                (sec.columns || effectiveThemeConfig.gridColumns || 3) === cols
                                  ? 'bg-blue-600 text-white'
                                  : 'hover:text-blue-300'
                              }`}
                              title={`${cols} Columns`}
                            >
                              {cols}c
                            </button>
                          ))}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setInlineEditSecId((cur) => (cur === sec.id ? null : sec.id))}
                        className={`p-0.5 rounded border-l border-slate-700 pl-1.5 ${inlineEditSecId === sec.id ? 'text-blue-300' : 'hover:text-blue-300'}`}
                        title="Inline edit title & subtitle (or double-click section)"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={secIdx === 0}
                        onClick={() => onReorderSections?.(secIdx, secIdx - 1)}
                        className="px-1 hover:text-blue-300 disabled:opacity-30"
                        title="Move up"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={secIdx === effectiveThemeConfig.sections.length - 1}
                        onClick={() => onReorderSections?.(secIdx, secIdx + 1)}
                        className="px-1 hover:text-blue-300 disabled:opacity-30"
                        title="Move down"
                      >
                        ↓
                      </button>
                      {onDuplicateSection && (
                        <button
                          type="button"
                          onClick={() => onDuplicateSection(sec.id)}
                          className="p-0.5 hover:text-blue-300"
                          title="Duplicate section"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onUpdateSection?.(sec.id, { visible: !sec.visible })}
                        className="p-0.5 hover:text-blue-300"
                        title={sec.visible ? 'Hide section' : 'Show section'}
                      >
                        {sec.visible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3 text-emerald-300" />}
                      </button>
                      {onDeleteSection && effectiveThemeConfig.sections.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteSection(sec.id)}
                          className="p-0.5 hover:text-rose-400"
                          title="Delete section"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                  {isEditing && inlineEditSecId === sec.id && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="relative z-20 mx-auto max-w-2xl mt-2 mb-1 p-3 rounded-lg bg-slate-900/95 text-white border border-blue-500/60 shadow-xl text-left space-y-2"
                    >
                      <div className="flex items-center justify-between text-[11px] text-blue-300 font-semibold">
                        <span>Inline Edit — {sec.type}</span>
                        <button
                          type="button"
                          onClick={() => setInlineEditSecId(null)}
                          className="text-slate-300 hover:text-white px-1.5 py-0.5 rounded bg-slate-800"
                        >
                          Done
                        </button>
                      </div>
                      <input
                        value={sec.badgeText || ''}
                        onChange={(e) => onUpdateSection?.(sec.id, { badgeText: e.target.value })}
                        placeholder="Badge text (e.g. NEW ARRIVALS)..."
                        className="w-full px-2.5 py-1.5 rounded bg-slate-800 border border-slate-700 text-xs text-slate-200"
                      />
                      <input
                        value={sec.title}
                        onChange={(e) => onUpdateSection?.(sec.id, { title: e.target.value })}
                        placeholder="Section heading..."
                        className="w-full px-2.5 py-1.5 rounded bg-slate-800 border border-slate-700 text-xs text-white"
                      />
                      <input
                        value={sec.subtitle}
                        onChange={(e) => onUpdateSection?.(sec.id, { subtitle: e.target.value })}
                        placeholder="Section subtitle..."
                        className="w-full px-2.5 py-1.5 rounded bg-slate-800 border border-slate-700 text-xs text-slate-200"
                      />
                      <textarea
                        rows={2}
                        value={sec.body || ''}
                        onChange={(e) => onUpdateSection?.(sec.id, { body: e.target.value })}
                        placeholder="Body / rich copy..."
                        className="w-full px-2.5 py-1.5 rounded bg-slate-800 border border-slate-700 text-xs text-slate-200"
                      />
                    </div>
                  )}
                  <div
                    className={`${isEditing ? 'pointer-events-none select-none' : ''} ${
                      embeddedPreview
                        ? ''
                        : `${sec.visibility?.mobile === false ? 'hidden md:block' : ''} ${
                            sec.visibility?.tablet === false ? 'md:hidden lg:block' : ''
                          } ${sec.visibility?.desktop === false ? 'lg:hidden' : ''}`
                    }`}
                  >
                    {renderPageSection(sec)}
                  </div>
                </div>
              </div>
            );
          })}
        {subPage.kind === 'home' && isEditing && onInsertSection && (
          <div className="py-3 flex justify-center relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const endIdx = effectiveThemeConfig.sections.length;
                setInsertMenuAt(insertMenuAt === endIdx ? null : endIdx);
              }}
              className="px-3 py-1 rounded-full border border-dashed border-blue-400 text-blue-500 hover:bg-blue-500/10 text-xs font-medium flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Section at Bottom
            </button>
            {insertMenuAt === effectiveThemeConfig.sections.length && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute bottom-11 z-30 bg-slate-900 text-white rounded-lg shadow-xl border border-slate-700 p-2 flex flex-wrap gap-1 max-w-md"
              >
                {(
                  [
                    ['hero', 'Hero'],
                    ['featured-products', 'Products'],
                    ['collection-grid', 'Collections'],
                    ['editorial-story', 'Story'],
                    ['gallery', 'Gallery'],
                    ['testimonials', 'Testimonials'],
                    ['promo-banner', 'Promo'],
                    ['finder-bar', 'Finder'],
                    ['shop-the-look', 'Lookbook'],
                    ['specs-spotlight', 'Specs'],
                    ['comparison-matrix', 'Compare'],
                    ['faq-accordion', 'FAQ'],
                    ['rich-html', 'Rich HTML'],
                    ['newsletter', 'Newsletter'],
                    ['custom-notice', 'Notice'],
                  ] as [PageSection['type'], string][]
                ).map(([t, lbl]) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      onInsertSection(effectiveThemeConfig.sections.length, t);
                      setInsertMenuAt(null);
                    }}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-[#1875F0] text-[11px] font-medium"
                  >
                    + {lbl}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* CATALOG PAGE */}
        {subPage.kind === 'catalog' && (
          <section className="max-w-7xl mx-auto px-6 py-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-current/10">
              <div>
                <h1 className={`${theme.headingFont} text-4xl ${theme.textPrimary}`}>{strings.shop}</h1>
                <p className={`text-sm mt-1 ${theme.textMuted}`}>
                  {filteredProducts.length} {filteredProducts.length === 1 ? 'item' : 'items'} available in {activeCurrency.code}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${theme.textMuted}`} />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={strings.searchPlaceholder}
                    className={`pl-9 pr-3 py-2 text-sm border ${theme.borderClass} ${theme.surfaceBg} ${theme.textPrimary} ${btnRadius} w-56`}
                  />
                </div>
                <input
                  type="number"
                  min="0"
                  value={minPriceFilter}
                  onChange={(e) => setMinPriceFilter(e.target.value)}
                  placeholder={`Min ${activeCurrency.symbol}`}
                  className={`px-2.5 py-2 text-xs border ${theme.borderClass} ${theme.surfaceBg} ${theme.textPrimary} ${btnRadius} w-24`}
                />
                <input
                  type="number"
                  min="0"
                  value={maxPriceFilter}
                  onChange={(e) => setMaxPriceFilter(e.target.value)}
                  placeholder={`Max ${activeCurrency.symbol}`}
                  className={`px-2.5 py-2 text-xs border ${theme.borderClass} ${theme.surfaceBg} ${theme.textPrimary} ${btnRadius} w-24`}
                />
                <label className={`inline-flex items-center gap-1.5 text-xs ${theme.textPrimary} cursor-pointer`}>
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="rounded"
                  />
                  In Stock
                </label>
                <select
                  aria-label="Sort products"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className={`px-3 py-2 text-sm border ${theme.borderClass} ${theme.surfaceBg} ${theme.textPrimary} ${btnRadius}`}
                >
                  {(industryConfig?.sortOptions.filter((s) => s.enabled).length
                    ? industryConfig.sortOptions
                        .filter((s) => s.enabled)
                        .map((s) => ({
                          value: s.field.startsWith('attr:') ? `${s.field}:${s.direction}` : s.id,
                          label: s.label,
                        }))
                    : [
                        { value: 'featured', label: 'Featured' },
                        { value: 'price-asc', label: 'Price: Low to High' },
                        { value: 'price-desc', label: 'Price: High to Low' },
                        { value: 'rating', label: 'Highest Rated' },
                      ]
                  ).map((opt) => (
                    <option key={opt.value} value={opt.value} className="text-slate-900">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-6">
              <CompatibilityFinderBar
                industryConfig={industryConfig}
                compatFilter={compatFilter}
                onChangeCompatFilter={setCompatFilter}
                compatOptions={compatOptions}
                borderClass={theme.borderClass}
                accentColor={accentColor}
                btnRadius={btnRadius}
              />
            </div>

            {/* Category Filter Strip */}
            <div className="flex flex-wrap gap-2 py-4">
              <button
                type="button"
                data-sf-tab=""
                data-active={selectedCategory === 'all' ? 'true' : 'false'}
                onClick={() => setSelectedCategory('all')}
                className={`px-3.5 py-1.5 text-xs border ${theme.borderClass} ${
                  selectedCategory === 'all' ? 'font-semibold underline underline-offset-4' : theme.textMuted
                } ${btnRadius}`}
              >
                {strings.allCategories}
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  data-sf-tab=""
                  data-active={selectedCategory === c.id ? 'true' : 'false'}
                  onClick={() => setSelectedCategory(c.id)}
                  className={`px-3.5 py-1.5 text-xs border ${theme.borderClass} ${
                    selectedCategory === c.id ? 'font-semibold underline underline-offset-4' : theme.textMuted
                  } ${btnRadius}`}
                >
                  {c.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-2">
              {industryConfig && industryConfig.searchFacets.some((f) => f.enabled && f.type !== 'compatibility') && (
                <aside className="lg:col-span-3">
                  <DynamicFacetSidebar
                    industryConfig={industryConfig}
                    facetCounts={remoteFacetCounts}
                    selectedFacets={selectedFacets}
                    onToggleFacet={(attrKey, val) =>
                      setSelectedFacets((prev) => {
                        const curr = prev[attrKey] ?? [];
                        const next = curr.includes(val) ? curr.filter((v) => v !== val) : [...curr, val];
                        return { ...prev, [attrKey]: next };
                      })
                    }
                    onClearAll={() => {
                      setSelectedFacets({});
                      setCompatFilter({ make: '', model: '', year: '' });
                    }}
                    borderClass={theme.borderClass}
                    accentColor={accentColor}
                    mutedClass={theme.textMuted}
                  />
                </aside>
              )}
              <div className={industryConfig && industryConfig.searchFacets.some((f) => f.enabled && f.type !== 'compatibility') ? 'lg:col-span-9' : 'lg:col-span-12'}>
                {filteredProducts.length === 0 ? (
                  <div className="py-16 text-center">
                    <p className={`text-sm ${theme.textMuted}`}>No products match your search criteria.</p>
                  </div>
                ) : (
                  <div className={`grid ${resolveGridCols()}`}>{filteredProducts.map((p, idx) => renderProductCard(p, idx))}</div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* PRODUCT DETAIL PAGE (PDP) */}
        {subPage.kind === 'product' && activeProduct && (
          <section className="max-w-7xl mx-auto px-6 py-10">
            <button
              type="button"
              onClick={() => setSubPage({ kind: 'catalog' })}
              className={`inline-flex items-center gap-1.5 text-xs uppercase tracking-wider ${theme.textMuted} hover:opacity-80 mb-8`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to {strings.shop}
            </button>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
              <div className="lg:col-span-7 space-y-4">
                <div data-sf-media="" className={`aspect-[4/3] overflow-hidden border ${theme.borderClass} ${theme.surfaceBg}`}>
                  <SafeImage
                    src={activeProduct.images[activeImageIdx] || activeProduct.images[0]}
                    alt={activeProduct.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                {activeProduct.images.length > 1 && (
                  <div className="grid grid-cols-4 gap-3">
                    {activeProduct.images.map((img, i) => (
                      <button
                        key={i}
                        type="button"
                        data-sf-media=""
                        aria-label={`Show image ${i + 1} of ${activeProduct.title}`}
                        onClick={() => setActiveImageIdx(i)}
                        className={`aspect-square overflow-hidden border transition ${
                          activeImageIdx === i ? 'border-current ring-1 ring-current' : `${theme.borderClass} opacity-75 hover:opacity-100`
                        }`}
                      >
                        <SafeImage src={img} alt={`${activeProduct.title} ${i + 1}`} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 space-y-6">
                <div>
                  <p className={`text-xs font-mono-tabular uppercase tracking-wider ${theme.textMuted}`}>
                    {activeVariant?.sku || activeProduct.sku} · {activeProduct.type}
                  </p>
                  <h1 className={`${theme.headingFont} text-3xl lg:text-4xl mt-1 ${theme.textPrimary}`}>
                    {activeProduct.title}
                  </h1>
                  <div className="mt-3 flex items-baseline gap-3">
                    <span className="font-mono-tabular text-2xl font-semibold">
                      {formatMoney((activeVariant?.price ?? activeProduct.price) + summarizeProductOptions(activeProduct, selectedOptions).delta)}
                    </span>
                    {activeProduct.compareAtPrice && activeProduct.compareAtPrice > activeProduct.price && (
                      <span className={`font-mono-tabular text-sm line-through ${theme.textMuted}`}>
                        {formatMoney(activeProduct.compareAtPrice)}
                      </span>
                    )}
                    <span className={`text-xs ${theme.textMuted}`}>
                      ★ {Number(activeProduct.rating ?? 0).toFixed(1)} ({activeProduct.reviewCount ?? 0} reviews)
                    </span>
                  </div>
                </div>

                <p className={`text-sm leading-relaxed ${theme.textMuted}`}>{activeProduct.description}</p>

                {((activeProduct.videos && activeProduct.videos.length > 0) || activeProduct.videoUrl) && (
                  <div className="space-y-2">
                    <p className="text-xs uppercase tracking-wider font-medium flex items-center gap-1.5">
                      <PlayCircle className="w-4 h-4" /> Product Video
                    </p>
                    {(activeProduct.videos && activeProduct.videos.length > 0
                      ? activeProduct.videos
                      : activeProduct.videoUrl
                        ? [activeProduct.videoUrl]
                        : []
                    ).map((vSrc, vIdx) =>
                      /\.(mp4|webm|mov)(\?|$)/i.test(vSrc) || vSrc.startsWith('/api/v1/media/') ? (
                        <video
                          key={vIdx}
                          src={vSrc}
                          controls
                          playsInline
                          preload="metadata"
                          className={`w-full max-h-72 rounded border ${theme.borderClass} bg-black`}
                        />
                      ) : (
                        <a
                          key={vIdx}
                          href={vSrc}
                          target="_blank"
                          rel="noreferrer"
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold underline ${theme.textPrimary}`}
                        >
                          <PlayCircle className="w-4 h-4" /> Watch Product Video
                        </a>
                      ),
                    )}
                  </div>
                )}

                {/* Variant Selector */}
                {activeProduct.variants.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs uppercase tracking-wider font-medium">SKU Variant</p>
                    <div className="flex flex-wrap gap-2">
                      {activeProduct.variants.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          data-sf-tab=""
                          data-active={(activeVariant?.id || '') === v.id ? 'true' : 'false'}
                          onClick={() => setSelectedVariantId(v.id)}
                          className={`px-3.5 py-2 text-xs border transition ${btnRadius} ${
                            (activeVariant?.id || '') === v.id
                              ? 'border-current font-semibold ring-1 ring-current'
                              : `${theme.borderClass} ${theme.textMuted}`
                          }`}
                        >
                          {v.title} · {formatMoney(v.price)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Flexible Product Options & Modifiers (Swatches, Dropdown, Radio, Checkbox, Text Engraving, Date) */}
                {activeProduct.productOptions && activeProduct.productOptions.length > 0 && (
                  <div className={`space-y-4 pt-2 border-t ${theme.borderClass}`}>
                    {activeProduct.productOptions.map((opt) => (
                      <div key={opt.id} className="space-y-1.5">
                        <label className="block text-xs uppercase tracking-wider font-medium">
                          {opt.name}
                          {opt.required && <span className="text-rose-500 ml-1">*</span>}
                          {(opt.type === 'text' || opt.type === 'date') && (opt.priceDelta ?? opt.priceModifier ?? 0) > 0 && (
                            <span className={`ml-2 font-mono-tabular ${theme.textMuted}`}>
                              (+{formatMoney(opt.priceDelta ?? opt.priceModifier ?? 0)} if filled)
                            </span>
                          )}
                        </label>

                        {opt.type === 'swatch' && (
                          <div className="flex flex-wrap gap-2">
                            {(opt.choices || []).map((ch, idx) => {
                              const picked = selectedOptions[opt.id] === ch.label;
                              const mod = ch.priceDelta ?? ch.priceModifier ?? 0;
                              return (
                                <button
                                  key={ch.id || `${ch.label}-${idx}`}
                                  type="button"
                                  data-sf-tab=""
                                  data-active={picked ? 'true' : 'false'}
                                  onClick={() => setSelectedOptions((prev) => ({ ...prev, [opt.id]: ch.label }))}
                                  className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs border ${btnRadius} ${
                                    picked ? 'border-current font-semibold ring-1 ring-current' : `${theme.borderClass} ${theme.textMuted}`
                                  }`}
                                >
                                  <span className="w-3.5 h-3.5 rounded-full border border-black/25 shrink-0" style={{ backgroundColor: ch.colorHex || '#888' }} />
                                  <span>{ch.label}</span>
                                  {mod !== 0 && <span className="font-mono-tabular">+{formatMoney(mod)}</span>}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {opt.type === 'dropdown' && (
                          <select
                            value={String(selectedOptions[opt.id] || '')}
                            onChange={(e) => setSelectedOptions((prev) => ({ ...prev, [opt.id]: e.target.value }))}
                            className={`w-full px-3 py-2 text-xs border ${theme.borderClass} ${theme.surfaceBg} ${theme.textPrimary} ${btnRadius}`}
                          >
                            {(opt.choices || []).map((ch, idx) => {
                              const mod = ch.priceDelta ?? ch.priceModifier ?? 0;
                              return (
                                <option key={ch.id || `${ch.label}-${idx}`} value={ch.label} className="text-slate-900">
                                  {ch.label}
                                  {mod !== 0 ? ` (+${formatMoney(mod)})` : ''}
                                </option>
                              );
                            })}
                          </select>
                        )}

                        {opt.type === 'radio' && (
                          <div className="space-y-1.5">
                            {(opt.choices || []).map((ch, idx) => {
                              const mod = ch.priceDelta ?? ch.priceModifier ?? 0;
                              return (
                                <label key={ch.id || `${ch.label}-${idx}`} className="flex items-center justify-between text-xs cursor-pointer">
                                  <span className="flex items-center gap-2">
                                    <input
                                      type="radio"
                                      name={`pdp_opt_${opt.id}`}
                                      style={{ accentColor: primaryColor }}
                                      checked={selectedOptions[opt.id] === ch.label}
                                      onChange={() => setSelectedOptions((prev) => ({ ...prev, [opt.id]: ch.label }))}
                                    />
                                    <span>{ch.label}</span>
                                  </span>
                                  {mod !== 0 && <span className="font-mono-tabular">+{formatMoney(mod)}</span>}
                                </label>
                              );
                            })}
                          </div>
                        )}

                        {opt.type === 'checkbox' && (
                          <div className="space-y-1.5">
                            {(opt.choices || []).map((ch, idx) => {
                              const current = Array.isArray(selectedOptions[opt.id]) ? (selectedOptions[opt.id] as string[]) : [];
                              const checked = current.includes(ch.label);
                              const mod = ch.priceDelta ?? ch.priceModifier ?? 0;
                              return (
                                <label key={ch.id || `${ch.label}-${idx}`} className="flex items-center justify-between text-xs cursor-pointer">
                                  <span className="flex items-center gap-2">
                                    <input
                                      type="checkbox"
                                      style={{ accentColor: primaryColor }}
                                      checked={checked}
                                      onChange={(e) =>
                                        setSelectedOptions((prev) => {
                                          const arr = Array.isArray(prev[opt.id]) ? (prev[opt.id] as string[]) : [];
                                          return {
                                            ...prev,
                                            [opt.id]: e.target.checked ? [...arr, ch.label] : arr.filter((v) => v !== ch.label),
                                          };
                                        })
                                      }
                                    />
                                    <span>{ch.label}</span>
                                  </span>
                                  {mod !== 0 && <span className="font-mono-tabular">+{formatMoney(mod)}</span>}
                                </label>
                              );
                            })}
                          </div>
                        )}

                        {opt.type === 'text' && (
                          <input
                            type="text"
                            maxLength={64}
                            value={String(selectedOptions[opt.id] || '')}
                            onChange={(e) => setSelectedOptions((prev) => ({ ...prev, [opt.id]: e.target.value }))}
                            placeholder={opt.placeholder || 'Enter custom engraving or note...'}
                            className={`w-full px-3 py-2 text-xs border ${theme.borderClass} bg-transparent ${btnRadius}`}
                          />
                        )}

                        {opt.type === 'date' && (
                          <input
                            type="date"
                            value={String(selectedOptions[opt.id] || '')}
                            onChange={(e) => setSelectedOptions((prev) => ({ ...prev, [opt.id]: e.target.value }))}
                            className={`w-full px-3 py-2 text-xs border ${theme.borderClass} bg-transparent ${btnRadius}`}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Volume Pricing Tiers */}
                {activeProduct.volumeTiers.length > 0 && (
                  <div data-sf-card="" className={`p-3.5 border ${theme.borderClass} ${theme.surfaceBg}`}>
                    <p className="text-xs font-semibold flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5" /> Volume Savings
                    </p>
                    <div className="mt-2 flex flex-wrap gap-4 text-xs font-mono-tabular">
                      {activeProduct.volumeTiers.map((t) => (
                        <span key={t.minQty}>
                          {t.minQty}+ units: {t.discountPercent}% off
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Quantity & Add to Bag */}
                <div className="flex items-center gap-3 pt-2">
                  <div data-sf-stepper="" className={`inline-flex items-center border ${theme.borderClass} ${btnRadius}`}>
                    <button type="button" onClick={() => setPdpQty((q) => Math.max(1, q - 1))} className="p-2.5 hover:opacity-70" aria-label="Decrease quantity">
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-4 text-sm font-mono-tabular">{pdpQty}</span>
                    <button type="button" onClick={() => setPdpQty((q) => q + 1)} className="p-2.5 hover:opacity-70" aria-label="Increase quantity">
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    data-sf-btn="primary"
                    disabled={activeProduct.type === 'physical' && activeProduct.stock <= 0}
                    onClick={() =>
                      quickAdd(
                        activeProduct,
                        activeVariant?.id,
                        pdpQty,
                        customizationNote.trim()
                          ? { ...selectedOptions, customization_note: customizationNote.trim() }
                          : selectedOptions,
                      )
                    }
                    style={{ backgroundColor: primaryColor, color: primaryFg }}
                    className={`flex-1 py-3 text-xs font-semibold uppercase tracking-wider hover:opacity-90 disabled:opacity-40 ${btnRadius}`}
                  >
                    {activeProduct.type === 'physical' && activeProduct.stock <= 0 ? strings.outOfStock : strings.addToBag}
                  </button>
                  <button type="button" data-sf-icon-btn="" onClick={() => toggleWishlist(activeProduct.id)} aria-label="Wishlist" className={`p-3 border ${theme.borderClass} ${btnRadius}`}>
                    <Heart className={`w-4 h-4 ${wishlistIds.includes(activeProduct.id) ? 'fill-current' : ''}`} />
                  </button>
                </div>

                <IndustryPdpModules
                  product={activeProduct}
                  industryConfig={industryConfig}
                  compatFilter={compatFilter}
                  cmsPages={cmsPages}
                  onNavigateCms={(cmsSlug) => setSubPage({ kind: 'cms', slug: cmsSlug })}
                  borderClass={theme.borderClass}
                  surfaceBg={theme.surfaceBg}
                  textMuted={theme.textMuted}
                  accentColor={accentColor}
                  btnRadius={btnRadius}
                  customizationNote={customizationNote}
                  onChangeCustomizationNote={setCustomizationNote}
                />

                {/* Specifications & Custom Fields Table */}
                {(Object.keys(activeProduct.attributes || {}).length > 0 || Object.keys(activeProduct.customFields || {}).length > 0) && (
                  <div className={`border-t ${theme.borderClass} pt-5`}>
                    <h2 className="text-xs uppercase tracking-wider font-semibold mb-3">Specifications &amp; Details</h2>
                    <dl className="divide-y divide-current/10 text-xs">
                      {Object.entries(activeProduct.attributes || {}).map(([k, v]) => (
                        <div key={k} className="py-2 flex justify-between gap-4">
                          <dt className={theme.textMuted}>{k}</dt>
                          <dd className="font-mono-tabular text-right">{v}</dd>
                        </div>
                      ))}
                      {Object.entries(activeProduct.customFields || {}).map(([k, v]) => (
                        <div key={k} className="py-2 flex justify-between gap-4">
                          <dt className={theme.textMuted}>{k}</dt>
                          <dd className="font-mono-tabular text-right">{v}</dd>
                        </div>
                      ))}
                      {activeProduct.dimensionsCm && (
                        <div className="py-2 flex justify-between gap-4">
                          <dt className={theme.textMuted}>Dimensions</dt>
                          <dd className="font-mono-tabular">{activeProduct.dimensionsCm}</dd>
                        </div>
                      )}
                    </dl>
                  </div>
                )}
              </div>
            </div>

            {/* Verified Reviews */}
            <div className={`mt-16 pt-10 border-t ${theme.borderClass} grid grid-cols-1 lg:grid-cols-12 gap-10`}>
              <div className="lg:col-span-7 space-y-4">
                <h2 className={`${theme.headingFont} text-2xl`}>Customer Reviews</h2>
                {reviews.filter((r) => r.productId === activeProduct.id).length === 0 ? (
                  <p className={`text-sm ${theme.textMuted}`}>No reviews yet for this product.</p>
                ) : (
                  reviews
                    .filter((r) => r.productId === activeProduct.id)
                    .map((r) => (
                      <div key={r.id} data-sf-card="" className={`p-4 border ${theme.borderClass} ${theme.surfaceBg}`}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold">{r.authorName}</span>
                          <span className="font-mono-tabular">{'★'.repeat(r.rating)}</span>
                        </div>
                        <p className={`text-sm mt-2 ${theme.textMuted}`}>{r.comment}</p>
                      </div>
                    ))
                )}
              </div>
              <form
                data-sf-card=""
                onSubmit={(e) => void handleSubmitReview(e, activeProduct.id)}
                className={`lg:col-span-5 p-6 border ${theme.borderClass} ${theme.surfaceBg} space-y-3 h-fit`}
              >
                <h3 className="text-sm font-semibold">Write a Review</h3>
                <input
                  required
                  value={reviewForm.authorName}
                  onChange={(e) => setReviewForm({ ...reviewForm, authorName: e.target.value })}
                  placeholder="Your name"
                  className={`w-full px-3 py-2 text-sm border ${theme.borderClass} bg-transparent ${btnRadius}`}
                />
                <select
                  value={reviewForm.rating}
                  onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}
                  className={`w-full px-3 py-2 text-sm border ${theme.borderClass} bg-transparent ${btnRadius}`}
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n} className="text-slate-900">
                      {n} Stars
                    </option>
                  ))}
                </select>
                <textarea
                  required
                  rows={3}
                  value={reviewForm.comment}
                  onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                  placeholder="Share build quality, finish, or fit notes…"
                  className={`w-full px-3 py-2 text-sm border ${theme.borderClass} bg-transparent ${btnRadius}`}
                />
                <button
                  type="submit"
                  disabled={submittingReview}
                  style={{ backgroundColor: primaryColor, color: primaryFg }}
                  className={`px-4 py-2 text-xs font-semibold disabled:opacity-50 ${btnRadius}`}
                >
                  {submittingReview ? 'Submitting…' : 'Publish Review'}
                </button>
              </form>
            </div>
          </section>
        )}

        {/* MULTI-STEP CHECKOUT */}
        {subPage.kind === 'checkout' && (
          <section className="max-w-6xl mx-auto px-6 py-10">
            <button
              type="button"
              onClick={() => setSubPage({ kind: 'catalog' })}
              className={`inline-flex items-center gap-1.5 text-xs uppercase tracking-wider ${theme.textMuted} mb-6`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Continue Shopping
            </button>
            <h1 className={`${theme.headingFont} text-3xl lg:text-4xl mb-8`}>Checkout</h1>

            {cartItems.length === 0 ? (
              <div data-sf-card="" className={`p-10 border ${theme.borderClass} text-center space-y-4`}>
                <p className={theme.textMuted}>{strings.emptyBag}</p>
                <button
                  type="button"
                  onClick={() => setSubPage({ kind: 'catalog' })}
                  style={{ backgroundColor: primaryColor, color: primaryFg }}
                  className={`px-5 py-2.5 text-xs ${btnRadius}`}
                >
                  {strings.continueShopping}
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handlePlaceOrder(e)} className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                <div className="lg:col-span-7 space-y-6">
                  {/* Contact & Shipping */}
                  <div data-sf-card="" className={`p-6 border ${theme.borderClass} ${theme.surfaceBg} space-y-4`}>
                    <h2 className="text-sm font-semibold uppercase tracking-wider">1. Customer & Shipping Address</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        required
                        value={checkoutForm.customerName}
                        onChange={(e) => setCheckoutForm({ ...checkoutForm, customerName: e.target.value })}
                        placeholder="Full name"
                        className={`px-3 py-2 text-sm border ${theme.borderClass} bg-transparent ${btnRadius}`}
                      />
                      <input
                        required
                        type="email"
                        value={checkoutForm.customerEmail}
                        onChange={(e) => setCheckoutForm({ ...checkoutForm, customerEmail: e.target.value })}
                        placeholder="Email address"
                        className={`px-3 py-2 text-sm border ${theme.borderClass} bg-transparent ${btnRadius}`}
                      />
                    </div>
                    <input
                      required
                      value={checkoutForm.line1}
                      onChange={(e) => setCheckoutForm({ ...checkoutForm, line1: e.target.value })}
                      placeholder="Street address"
                      className={`w-full px-3 py-2 text-sm border ${theme.borderClass} bg-transparent ${btnRadius}`}
                    />
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <input
                        required
                        value={checkoutForm.city}
                        onChange={(e) => setCheckoutForm({ ...checkoutForm, city: e.target.value })}
                        placeholder="City"
                        className={`px-3 py-2 text-sm border ${theme.borderClass} bg-transparent ${btnRadius}`}
                      />
                      <input
                        value={checkoutForm.region}
                        onChange={(e) => setCheckoutForm({ ...checkoutForm, region: e.target.value })}
                        placeholder="State / Region"
                        className={`px-3 py-2 text-sm border ${theme.borderClass} bg-transparent ${btnRadius}`}
                      />
                      <input
                        required
                        value={checkoutForm.postalCode}
                        onChange={(e) => setCheckoutForm({ ...checkoutForm, postalCode: e.target.value })}
                        placeholder="Postal code"
                        className={`px-3 py-2 text-sm border ${theme.borderClass} bg-transparent ${btnRadius}`}
                      />
                      <select
                        value={checkoutForm.country}
                        onChange={(e) => setCheckoutForm({ ...checkoutForm, country: e.target.value })}
                        className={`px-3 py-2 text-sm border ${theme.borderClass} bg-transparent ${btnRadius}`}
                      >
                        {(store.supportedCountries ?? [store.country]).sort().map((code) => {
                          const meta = WORLD_COUNTRIES.find((c) => c.code === code) ?? { code, name: code, flag: '🌐' };
                          return (
                            <option key={code} value={code} className="text-slate-900">
                              {meta.flag} {code} — {meta.name}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>

                  {/* Shipping Method */}
                  <div data-sf-card="" className={`p-6 border ${theme.borderClass} ${theme.surfaceBg} space-y-3`}>
                    <h2 className="text-sm font-semibold uppercase tracking-wider">2. Shipping Method</h2>
                    {shippingMethods.map((m) => (
                      <label
                        key={m.id}
                        data-sf-option=""
                        data-selected={checkoutForm.shippingMethodId === m.id ? 'true' : 'false'}
                        className={`flex items-center justify-between p-3 border ${theme.borderClass} cursor-pointer ${btnRadius}`}
                      >
                        <span className="flex items-center gap-3 text-sm">
                          <input
                            type="radio"
                            name="shippingMethod"
                            style={{ accentColor: primaryColor }}
                            checked={checkoutForm.shippingMethodId === m.id}
                            onChange={() => setCheckoutForm({ ...checkoutForm, shippingMethodId: m.id })}
                          />
                          <span>
                            <strong className="font-medium block">{m.name}</strong>
                            <span className={`text-xs ${theme.textMuted}`}>{m.estimatedDays}</span>
                          </span>
                        </span>
                        <span className="font-mono-tabular text-sm">
                          {m.type === 'local_pickup' || m.type === 'free' ? 'Free' : formatMoney(m.rate)}
                        </span>
                      </label>
                    ))}
                  </div>

                  {/* Payment Provider */}
                  <div data-sf-card="" className={`p-6 border ${theme.borderClass} ${theme.surfaceBg} space-y-3`}>
                    <h2 className="text-sm font-semibold uppercase tracking-wider">3. Payment Method</h2>
                    {paymentGateways.map((pg) => (
                      <label
                        key={pg.id}
                        data-sf-option=""
                        data-selected={checkoutForm.paymentProvider === pg.provider ? 'true' : 'false'}
                        className={`flex items-center justify-between p-3 border ${theme.borderClass} cursor-pointer ${btnRadius}`}
                      >
                        <span className="flex items-center gap-3 text-sm">
                          <input
                            type="radio"
                            name="paymentProvider"
                            style={{ accentColor: primaryColor }}
                            checked={checkoutForm.paymentProvider === pg.provider}
                            onChange={() =>
                              setCheckoutForm({
                                ...checkoutForm,
                                paymentProvider: pg.provider as typeof checkoutForm.paymentProvider,
                              })
                            }
                          />
                          <span>
                            <strong className="font-medium block">{pg.label}</strong>
                            <span className={`text-xs ${theme.textMuted}`}>
                              {pg.mode === 'sandbox' ? 'Sandbox test mode' : 'Live gateway'}
                              {pg.instructions ? ` · ${pg.instructions}` : ''}
                            </span>
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Order Summary & Promo Codes */}
                <aside className="lg:col-span-5">
                  <div data-sf-card="" className={`p-6 border ${theme.borderClass} ${theme.surfaceBg} space-y-5 sticky top-24`}>
                    <h2 className="text-sm font-semibold uppercase tracking-wider">Order Summary</h2>
                    <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                      {cartItems.map((it) => (
                        <div key={`${it.productId}-${it.variantId || 'base'}-${it.optionKey || ''}`} className="flex items-center justify-between gap-3 text-sm">
                          <div className="min-w-0">
                            <p className="font-medium truncate">{it.title}</p>
                            <p className={`text-xs font-mono-tabular ${theme.textMuted}`}>
                              Qty {it.quantity} · {it.sku}
                            </p>
                          </div>
                          <span className="font-mono-tabular shrink-0">{formatMoney(it.price * it.quantity)}</span>
                        </div>
                      ))}
                    </div>

                    <div className={`pt-4 border-t ${theme.borderClass} space-y-2.5`}>
                      <div>
                        <label className={`text-xs ${theme.textMuted} block mb-1`}>Coupon Code (try WELCOME15)</label>
                        <input
                          value={checkoutForm.couponCode}
                          onChange={(e) => setCheckoutForm({ ...checkoutForm, couponCode: e.target.value })}
                          placeholder="WELCOME15"
                          className={`w-full px-3 py-2 text-sm font-mono-tabular uppercase border ${theme.borderClass} bg-transparent ${btnRadius}`}
                        />
                      </div>
                      <div>
                        <label className={`text-xs ${theme.textMuted} block mb-1`}>Gift Card (try ALDER-GIFT-100)</label>
                        <input
                          value={checkoutForm.giftCardCode}
                          onChange={(e) => setCheckoutForm({ ...checkoutForm, giftCardCode: e.target.value })}
                          placeholder="ALDER-GIFT-100"
                          className={`w-full px-3 py-2 text-sm font-mono-tabular uppercase border ${theme.borderClass} bg-transparent ${btnRadius}`}
                        />
                      </div>
                    </div>

                    {placedCheckoutNotices.length > 0 && (
                      <div className={`pt-3 border-t ${theme.borderClass} flex flex-wrap gap-3 text-[11px] ${theme.textMuted}`}>
                        {placedCheckoutNotices.map((pg) => (
                          <button key={pg.id} type="button" onClick={() => setSubPage({ kind: 'cms', slug: pg.slug })} className="underline hover:opacity-80">
                            {pg.title}
                          </button>
                        ))}
                      </div>
                    )}

                    {quote && (
                      <dl className={`pt-4 border-t ${theme.borderClass} space-y-2 text-sm font-mono-tabular`}>
                        <div className="flex justify-between">
                          <dt className={theme.textMuted}>Subtotal</dt>
                          <dd>{formatOrderAmount(quote.subtotal, quote.currency)}</dd>
                        </div>
                        {quote.discountTotal > 0 && (
                          <div className="flex justify-between text-emerald-600">
                            <dt>Discount ({quote.appliedDiscountCode})</dt>
                            <dd>-{formatOrderAmount(quote.discountTotal, quote.currency)}</dd>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <dt className={theme.textMuted}>Shipping</dt>
                          <dd>{quote.shippingTotal === 0 ? 'Free' : formatOrderAmount(quote.shippingTotal, quote.currency)}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className={theme.textMuted}>Estimated Tax / GST</dt>
                          <dd>{formatOrderAmount(quote.taxTotal, quote.currency)}</dd>
                        </div>
                        {quote.giftCardRedeemed > 0 && (
                          <div className="flex justify-between text-emerald-600">
                            <dt>Gift Card</dt>
                            <dd>-{formatOrderAmount(quote.giftCardRedeemed, quote.currency)}</dd>
                          </div>
                        )}
                        <div className={`pt-3 border-t ${theme.borderClass} flex justify-between text-base font-bold`}>
                          <dt>Total ({quote.currency})</dt>
                          <dd>{formatOrderAmount(quote.total, quote.currency)}</dd>
                        </div>
                      </dl>
                    )}

                    <button
                      type="submit"
                      data-sf-btn="primary"
                      disabled={placingOrder}
                      style={{ backgroundColor: primaryColor, color: primaryFg }}
                      className={`w-full py-3.5 text-xs font-semibold uppercase tracking-wider hover:opacity-90 disabled:opacity-50 ${btnRadius}`}
                    >
                      {placingOrder
                        ? 'Initiating Checkout…'
                        : checkoutForm.paymentProvider === 'phonepe'
                          ? 'Pay with PhonePe UPI / Wallet'
                          : checkoutForm.paymentProvider === 'paytm'
                            ? 'Pay with Paytm UPI / Wallet'
                            : checkoutForm.paymentProvider === 'razorpay'
                              ? 'Pay with Razorpay UPI / Card'
                              : 'Place Order'}
                    </button>
                  </div>
                </aside>
              </form>
            )}
          </section>
        )}

        {/* ORDER CONFIRMATION */}
        {subPage.kind === 'confirmation' && (
          <section className="max-w-2xl mx-auto px-6 py-16 text-center space-y-6">
            <div className="w-12 h-12 mx-auto rounded-full bg-emerald-600/15 text-emerald-600 flex items-center justify-center">
              <Check className="w-6 h-6" />
            </div>
            <div>
              <p className={`text-xs font-mono-tabular uppercase tracking-widest ${theme.textMuted}`}>
                Order Confirmed · {subPage.order.orderNumber} · {subPage.order.paymentStatus.toUpperCase()}
              </p>
              <h1 className={`${theme.headingFont} text-4xl mt-2`}>Thank you, {subPage.order.customerName}</h1>
              <p className={`text-sm mt-2 ${theme.textMuted}`}>
                A receipt has been queued for {subPage.order.customerEmail}. Inventory and order records are synced immediately in the merchant dashboard.
              </p>
              {subPage.order.paymentReference && (
                <p className="mt-2 text-xs font-mono-tabular text-emerald-600">
                  Transaction Reference: {subPage.order.paymentReference}
                </p>
              )}
            </div>
            <div data-sf-card="" className={`p-6 border ${theme.borderClass} ${theme.surfaceBg} text-left space-y-3`}>
              {subPage.order.items.map((it, idx) => {
                const prod = products.find((p) => p.id === it.productId);
                return (
                  <div key={idx} className="space-y-1">
                    <div className="flex justify-between text-sm gap-4">
                      <span>
                        {it.title} × {it.quantity}
                      </span>
                      <span className="font-mono-tabular shrink-0">
                        {formatOrderAmount(it.lineTotal, subPage.order.currency)}
                      </span>
                    </div>
                    {prod?.downloadUrl && (
                      <a
                        href={prod.downloadUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1875F0] hover:underline"
                      >
                        <Download className="w-3.5 h-3.5" /> Download Digital File
                      </a>
                    )}
                  </div>
                );
              })}
              <div className={`pt-3 border-t ${theme.borderClass} flex justify-between font-semibold font-mono-tabular`}>
                <span>Total ({subPage.order.paymentProvider})</span>
                <span>{formatOrderAmount(subPage.order.total, subPage.order.currency)}</span>
              </div>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => setSubPage({ kind: 'home' })}
                style={{ backgroundColor: primaryColor, color: primaryFg }}
                className={`px-6 py-2.5 text-xs uppercase tracking-wider ${btnRadius}`}
              >
                Return to Storefront
              </button>
              {user && (
                <button
                  type="button"
                  onClick={() => setView({ name: 'admin', section: 'orders' })}
                  className={`px-6 py-2.5 text-xs uppercase tracking-wider border ${theme.borderClass} ${btnRadius}`}
                >
                  Inspect Order in Admin
                </button>
              )}
            </div>
          </section>
        )}

        {/* CUSTOMER ACCOUNT, ORDER TRACKING & B2B QUOTE */}
        {subPage.kind === 'account' && (
          <section className="max-w-6xl mx-auto px-6 py-12 space-y-10">
            <ShopperAccountPortal
              store={store}
              activeCurrency={activeCurrency.code}
              requestedTab={accountRequestedTab}
              requestedTabSeq={accountRequestedTabSeq}
              authSyncKey={accountAuthSyncKey}
              onAuthStateChange={setShopperSignedIn}
              wishlistProducts={products.filter((p) => wishlistIds.includes(p.id))}
              onOpenProduct={openProduct}
              onQuickAdd={(p) => quickAdd(p)}
              onRemoveWishlist={toggleWishlist}
              themeStyle={{
                surfaceBg: theme.surfaceBg,
                pageBg: theme.pageBg,
                borderClass: theme.borderClass,
                textPrimary: theme.textPrimary,
                textMuted: theme.textMuted,
                headingFont: theme.headingFont,
                bodyFont: theme.bodyFont,
                isDark: theme.isDark,
                primaryColor,
                primaryFg,
                accentColor,
                accentFg,
                btnRadius,
                cardStyle: previewThemeOverride ? theme.cardStyle : effectiveThemeConfig?.cardStyle ?? theme.cardStyle,
                uiLibrary: effectiveUiLibrary,
              }}
              onReorder={(order) => {
                for (const item of order.items) {
                  const liveProd = data?.products.find((p) => p.id === item.productId);
                  const baseUnitPrice = liveProd
                    ? liveProd.price
                    : item.unitPrice / (order.exchangeRateToBase || 1);
                  addToCart(
                    slug,
                    {
                      productId: item.productId,
                      variantId: item.variantId,
                      selectedOptions: item.selectedOptions,
                      title: item.title,
                      sku: item.sku,
                      price: baseUnitPrice,
                      image: liveProd?.images[0],
                    },
                    item.quantity,
                  );
                }
                setCartOpen(true);
                pushToast('success', `Added ${order.items.length} item(s) from #${order.orderNumber} to your bag.`);
              }}
            />
            {/* Request a Bulk Quote Section */}
            <form
              data-sf-hero-card=""
              onSubmit={(e) => void handleB2bSubmit(e)}
              className={`border ${theme.borderClass} ${theme.surfaceBg} overflow-hidden`}
            >
              <div className="grid grid-cols-1 lg:grid-cols-12">
                {/* Left Info Panel */}
                <div
                  className={`lg:col-span-4 p-6 sm:p-8 flex flex-col justify-between gap-6 border-b lg:border-b-0 lg:border-r ${theme.borderClass}`}
                  style={{
                    background: `linear-gradient(145deg, color-mix(in srgb, ${accentColor} ${theme.isDark ? '14%' : '7%'}, transparent), color-mix(in srgb, ${primaryColor} ${theme.isDark ? '10%' : '4%'}, transparent))`,
                  }}
                >
                  <div className="space-y-3">
                    <span
                      data-sf-badge=""
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] border ${theme.borderClass} ${theme.surfaceBg} ${btnRadius}`}
                    >
                      Trade &amp; Volume Pricing · 20% Off Est.
                    </span>
                    <h2 className={`${theme.headingFont} text-2xl sm:text-3xl leading-tight`}>
                      Request a Bulk Quote
                    </h2>
                    <p className={`text-xs sm:text-sm ${theme.textMuted} leading-relaxed`}>
                      Select your products and quantities to build a multi-SKU bulk quote, add your contact and delivery details, and submit directly to our wholesale team.
                    </p>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    {[
                      { title: '20% Volume Discount', desc: 'Automatic trade estimate on orders of 4+ units per SKU.' },
                      { title: 'Multi-SKU Quote Builder', desc: 'Combine multiple catalog items and quantities in one request.' },
                      { title: 'Direct Wholesale Review', desc: 'Routed straight to the merchant team for fast turnaround.' },
                    ].map((item) => (
                      <div key={item.title} className={`p-3 border ${theme.borderClass} ${theme.surfaceBg} ${btnRadius}`}>
                        <div className="font-semibold">{item.title}</div>
                        <div className={`${theme.textMuted} mt-0.5`}>{item.desc}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right Form Panel */}
                <div className="lg:col-span-8 p-6 sm:p-8 space-y-5">
                  {lastQuoteNumber && (
                    <div
                      role="status"
                      className={`p-3 text-xs border ${btnRadius} ${
                        theme.isDark ? 'bg-emerald-950/50 border-emerald-800/60 text-emerald-200' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      }`}
                    >
                      Quote <strong>{lastQuoteNumber}</strong> submitted! Our wholesale team will respond with formal pricing.
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1">
                      <label className="block text-xs font-medium">Company</label>
                      <input
                        value={b2bForm.companyName}
                        onChange={(e) => setB2bForm({ ...b2bForm, companyName: e.target.value })}
                        placeholder="Nordic Interiors AB (optional)"
                        className={`w-full px-3 py-2 text-sm border ${theme.borderClass} ${theme.pageBg} ${theme.textPrimary} ${btnRadius}`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium">Buyer / Contact Name *</label>
                      <input
                        required
                        value={b2bForm.contactName}
                        onChange={(e) => setB2bForm({ ...b2bForm, contactName: e.target.value })}
                        placeholder="Nadia Lindqvist"
                        className={`w-full px-3 py-2 text-sm border ${theme.borderClass} ${theme.pageBg} ${theme.textPrimary} ${btnRadius}`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium">Email</label>
                      <input
                        type="email"
                        value={b2bForm.contactEmail}
                        onChange={(e) => setB2bForm({ ...b2bForm, contactEmail: e.target.value })}
                        placeholder="procurement@company.com"
                        className={`w-full px-3 py-2 text-sm border ${theme.borderClass} ${theme.pageBg} ${theme.textPrimary} ${btnRadius}`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium">Phone</label>
                      <div className="flex gap-1.5">
                        <select
                          aria-label="Phone country dial code"
                          value={b2bForm.phoneCountryCode}
                          onChange={(e) => setB2bForm({ ...b2bForm, phoneCountryCode: e.target.value })}
                          className={`w-28 shrink-0 px-2 py-2 text-xs border ${theme.borderClass} ${theme.pageBg} ${theme.textPrimary} ${btnRadius}`}
                        >
                          {DIAL_CODE_OPTIONS.map((d) => (
                            <option key={`${d.iso}-${d.code}`} value={d.code}>
                              {d.flag} {d.code} ({d.iso})
                            </option>
                          ))}
                        </select>
                        <input
                          type="tel"
                          value={b2bForm.phone}
                          onChange={(e) => setB2bForm({ ...b2bForm, phone: e.target.value })}
                          placeholder="98765 43210"
                          className={`flex-1 min-w-0 px-3 py-2 text-sm border ${theme.borderClass} ${theme.pageBg} ${theme.textPrimary} ${btnRadius}`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-medium">Destination City / Country</label>
                    <input
                      value={b2bForm.shippingCity}
                      onChange={(e) => setB2bForm({ ...b2bForm, shippingCity: e.target.value })}
                      placeholder="Stockholm, SE"
                      className={`w-full px-3 py-2 text-sm border ${theme.borderClass} ${theme.pageBg} ${theme.textPrimary} ${btnRadius}`}
                    />
                  </div>

                  {/* Multi-SKU Line Items Builder */}
                  <div className={`p-3.5 border ${theme.borderClass} ${theme.pageBg} ${btnRadius} space-y-3`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider">Quote Line Items (MOQ 4)</span>
                      <button
                        type="button"
                        data-sf-btn="outline"
                        onClick={() => {
                          const fallbackId = b2bForm.productId || products[0]?.id || '';
                          if (!fallbackId) return;
                          setB2bForm((prev) => ({
                            ...prev,
                            items: [...(prev.items.length > 0 ? prev.items : [{ productId: fallbackId, quantity: prev.quantity }]), { productId: products[0]?.id || fallbackId, quantity: 10 }],
                          }));
                        }}
                        className={`px-2.5 py-1 text-[11px] font-medium border ${theme.borderClass} ${theme.surfaceBg} ${btnRadius} hover:opacity-80`}
                      >
                        + Add SKU
                      </button>
                    </div>

                    {(() => {
                      const activeLines =
                        b2bForm.items.length > 0
                          ? b2bForm.items
                          : [{ productId: b2bForm.productId || products[0]?.id || '', quantity: b2bForm.quantity }];
                      const estTotal = activeLines.reduce((sum, line) => {
                        const prod = products.find((p) => p.id === line.productId);
                        return sum + (prod ? prod.price * 0.8 * Math.max(4, line.quantity || 4) : 0);
                      }, 0);
                      return (
                        <div className="space-y-2.5">
                          {activeLines.map((line, idx) => {
                            const prod = products.find((p) => p.id === line.productId);
                            return (
                              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                <select
                                  value={line.productId}
                                  onChange={(e) => {
                                    const nextPid = e.target.value;
                                    if (b2bForm.items.length === 0) {
                                      setB2bForm({ ...b2bForm, productId: nextPid });
                                    } else {
                                      const next = [...b2bForm.items];
                                      next[idx] = { ...next[idx], productId: nextPid };
                                      setB2bForm({ ...b2bForm, items: next });
                                    }
                                  }}
                                  className={`sm:col-span-7 px-3 py-2 text-xs border ${theme.borderClass} ${theme.surfaceBg} ${theme.textPrimary} ${btnRadius}`}
                                >
                                  {products.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.title} · Trade ~{formatMoney(p.price * 0.8)}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="number"
                                  min={4}
                                  max={10000}
                                  value={line.quantity}
                                  onChange={(e) => {
                                    const q = Number(e.target.value);
                                    if (b2bForm.items.length === 0) {
                                      setB2bForm({ ...b2bForm, quantity: q });
                                    } else {
                                      const next = [...b2bForm.items];
                                      next[idx] = { ...next[idx], quantity: q };
                                      setB2bForm({ ...b2bForm, items: next });
                                    }
                                  }}
                                  aria-label="Wholesale quantity"
                                  className={`sm:col-span-3 px-3 py-2 text-xs font-mono-tabular border ${theme.borderClass} ${theme.surfaceBg} ${theme.textPrimary} ${btnRadius}`}
                                />
                                <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2 text-xs font-mono-tabular">
                                  <span>{prod ? formatMoney(prod.price * 0.8 * Math.max(4, line.quantity || 4)) : '—'}</span>
                                  {activeLines.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const next = activeLines.filter((_, i) => i !== idx);
                                        setB2bForm({ ...b2bForm, items: next });
                                      }}
                                      className="text-red-500 hover:opacity-75 text-xs font-semibold"
                                      aria-label="Remove SKU line"
                                    >
                                      ×
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                          <div className={`pt-2 border-t ${theme.borderClass} flex items-center justify-between text-xs`}>
                            <span className={theme.textMuted}>Estimated Trade Subtotal (20% volume discount)</span>
                            <span className="font-mono-tabular font-semibold text-sm">{formatMoney(estTotal)}</span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-medium">Additional Notes</label>
                    <textarea
                      rows={2}
                      value={b2bForm.notes}
                      onChange={(e) => setB2bForm({ ...b2bForm, notes: e.target.value })}
                      placeholder="Packaging requirements, dock scheduling, custom finishes, or PO reference…"
                      className={`w-full px-3 py-2 text-sm border ${theme.borderClass} ${theme.pageBg} ${theme.textPrimary} ${btnRadius}`}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={b2bSubmitting}
                    data-sf-btn="primary"
                    style={{ backgroundColor: accentColor, color: accentFg }}
                    className={`w-full py-2.5 text-xs font-semibold uppercase tracking-wider disabled:opacity-60 ${btnRadius}`}
                  >
                    {b2bSubmitting ? 'Submitting…' : 'Submit Request'}
                  </button>
                </div>
              </div>
            </form>
          </section>
        )}

        {/* CMS PAGE / JOURNAL */}
        {subPage.kind === 'cms' && activeCmsPage && (
          <div className="py-10">
            <article
              data-sf-prose=""
              className={`${
                activeCmsPage.layoutSettings?.containerWidth === 'narrow'
                  ? 'max-w-3xl'
                  : activeCmsPage.layoutSettings?.containerWidth === 'wide'
                    ? 'max-w-[1440px]'
                    : activeCmsPage.layoutSettings?.containerWidth === 'full'
                      ? 'max-w-full'
                      : 'max-w-5xl'
              } mx-auto px-6 py-8 space-y-6`}
            >
              {activeCmsPage.layoutSettings?.showBreadcrumb !== false && (
                <button type="button" onClick={() => setSubPage({ kind: 'home' })} className={`text-xs ${theme.textMuted} hover:underline`}>
                  ← Back to {store.name}
                </button>
              )}
              <p className={`text-xs uppercase tracking-[0.2em] ${theme.textMuted}`}>
                {activeCmsPage.kind === 'blog' ? 'Journal Entry' : activeCmsPage.kind === 'policy' ? 'Store Policy' : 'Storefront Page'}
              </p>
              <h1 className={`${theme.headingFont} text-4xl lg:text-5xl`}>{activeCmsPage.title}</h1>
              {activeCmsPage.content && (
                <div
                  className={`text-base leading-8 ${theme.textMuted} whitespace-pre-line`}
                  dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(activeCmsPage.content) }}
                />
              )}
            </article>
            {(activeCmsPage.blocks ?? []).map((block) => renderPageSection(block))}
          </div>
        )}
      </main>

      {/* Storefront Footer */}
      <footer
        onClick={(e) => {
          if (!isEditing) return;
          e.stopPropagation();
          onSelectElement?.({ kind: 'footer' });
        }}
        style={{
          backgroundColor: effectiveThemeConfig.footerBgColor || undefined,
          color: effectiveThemeConfig.footerTextColor || undefined,
        }}
        className={`border-t ${theme.borderClass} mt-16 py-12 ${
          isEditing ? 'cursor-pointer hover:outline hover:outline-2 hover:outline-blue-400/80' : ''
        } ${isEditing && selectedElement?.kind === 'footer' ? 'outline outline-2 outline-blue-500' : ''}`}
      >
        {effectiveThemeConfig?.footerStyle === 'minimal' ? (
          <div className={`${containerMaxClass} mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs`}>
            <p className={`${theme.headingFont} text-lg ${effectiveThemeConfig.footerTextColor ? '' : theme.textPrimary}`}>{brandLabel}</p>
            <p
              contentEditable={isEditing}
              suppressContentEditableWarning
              onBlur={(e) => {
                if (!isEditing) return;
                const txt = e.currentTarget.textContent?.trim() || '';
                onUpdateDraftConfig?.({ footerText: txt });
              }}
              className={`${effectiveThemeConfig.footerTextColor ? '' : theme.textMuted} ${isEditing ? 'outline-none focus:ring-1 focus:ring-blue-500 px-1 rounded' : ''}`}
            >
              {effectiveThemeConfig?.footerText || `© ${new Date().getFullYear()} ${brandLabel} · Powered by StoreVize`}
            </p>
          </div>
        ) : (() => {
          const shopLinks = activeFooterLinks.filter((l) => !l.column || l.column === 'shop');
          const companyLinks = activeFooterLinks.filter((l) => l.column === 'company');
          const supportLinks = activeFooterLinks.filter((l) => l.column === 'support');
          const renderFooterLink = (lnk: StorefrontNavLink) => {
            const idx = activeFooterLinks.findIndex((x) => x.id === lnk.id);
            const cls = `block text-left ${effectiveThemeConfig.footerTextColor ? 'opacity-85' : theme.textMuted} hover:underline ${
              isEditing ? 'px-1 py-0.5 rounded border border-dashed border-transparent hover:border-blue-400 cursor-grab' : ''
            } ${isEditing && selectedElement?.kind === 'footerLink' && selectedElement.id === lnk.id ? 'text-blue-400 border-blue-500 underline' : ''} ${
              !lnk.visible && isEditing ? 'opacity-40 line-through' : ''
            }`;
            if (isEditing) {
              return (
                <div
                  key={lnk.id}
                  role="button"
                  tabIndex={0}
                  draggable
                  onDragStart={(e) => {
                    e.stopPropagation();
                    e.dataTransfer.setData('text/plain', `ftr:${idx}`);
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const payload = e.dataTransfer.getData('text/plain');
                    if (payload.startsWith('ftr:')) {
                      const fromIdx = Number(payload.slice(4));
                      if (!Number.isNaN(fromIdx) && fromIdx !== idx) {
                        if (!effectiveThemeConfig.footerLinks?.length) {
                          const next = [...defaultFooterLinks];
                          const [moved] = next.splice(fromIdx, 1);
                          next.splice(idx, 0, moved);
                          onUpdateDraftConfig?.({ footerLinks: next });
                        } else {
                          onReorderFooterLinks?.(fromIdx, idx);
                        }
                      }
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectElement?.({ kind: 'footerLink', id: lnk.id });
                  }}
                  className={cls}
                >
                  <span
                    contentEditable
                    suppressContentEditableWarning
                    onBlur={(e) => {
                      const txt = e.currentTarget.textContent?.trim() || lnk.label;
                      if (txt !== lnk.label) {
                        const base = effectiveThemeConfig.footerLinks?.length ? effectiveThemeConfig.footerLinks : defaultFooterLinks;
                        onUpdateDraftConfig?.({
                          footerLinks: base.map((item) => (item.id === lnk.id ? { ...item, label: txt } : item)),
                        });
                      }
                    }}
                    className="outline-none"
                  >
                    {lnk.label}
                  </span>
                </div>
              );
            }
            return (
              <button key={lnk.id} type="button" onClick={() => navigateLinkTarget(lnk.target, lnk.linkRef)} className={cls}>
                {lnk.label}
              </button>
            );
          };

          return (
          <div className={`${containerMaxClass} mx-auto px-6 grid grid-cols-1 ${companyLinks.length ? 'md:grid-cols-5' : 'md:grid-cols-4'} gap-8 text-xs`}>
            <div className="md:col-span-2 space-y-2">
              <p
                contentEditable={isEditing}
                suppressContentEditableWarning
                onBlur={(e) => {
                  if (!isEditing) return;
                  const txt = e.currentTarget.textContent?.trim() || store.name;
                  if (txt !== brandLabel) onUpdateDraftConfig?.({ logoText: txt });
                }}
                className={`${theme.headingFont} text-2xl ${effectiveThemeConfig.footerTextColor ? '' : theme.textPrimary} ${
                  isEditing ? 'outline-none focus:ring-1 focus:ring-blue-500 px-1 rounded inline-block' : ''
                }`}
              >
                {brandLabel}
              </p>
              <p
                contentEditable={isEditing}
                suppressContentEditableWarning
                onBlur={(e) => {
                  if (!isEditing) return;
                  const txt = e.currentTarget.textContent?.trim() || '';
                  onUpdateDraftConfig?.({ footerText: txt });
                }}
                className={`${effectiveThemeConfig.footerTextColor ? 'opacity-80' : theme.textMuted} max-w-sm leading-relaxed ${
                  isEditing ? 'outline-none focus:ring-1 focus:ring-blue-500 px-1 rounded' : ''
                }`}
              >
                {effectiveThemeConfig?.footerText || store.tagline}
              </p>
              <p className={effectiveThemeConfig.footerTextColor ? 'opacity-70' : theme.textMuted}>
                {store.address} · {store.email}
              </p>
            </div>
            <div className="space-y-2">
              <p className="font-semibold uppercase tracking-wider">Storefront</p>
              {shopLinks.map(renderFooterLink)}
            </div>
            {companyLinks.length > 0 && (
              <div className="space-y-2">
                <p className="font-semibold uppercase tracking-wider">Company</p>
                {companyLinks.map(renderFooterLink)}
              </div>
            )}
            <div className="space-y-2">
              <p className="font-semibold uppercase tracking-wider">Customer Care</p>
              {supportLinks.map(renderFooterLink)}
              <p className={`flex items-center gap-1.5 ${effectiveThemeConfig.footerTextColor ? 'opacity-70' : theme.textMuted} pt-2`}>
                <Globe className="w-3.5 h-3.5" /> Powered by StoreVize (MIT)
              </p>
            </div>
          </div>
          );
        })()}
      </footer>

      {/* Slide-Over Shopping Bag Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[1px]">
          <div
            data-sf-drawer=""
            style={{ backgroundColor: theme.bgHex, color: theme.textHex }}
            className={`w-full max-w-md ${theme.pageBg} ${theme.textPrimary} h-full flex flex-col border-l ${theme.borderClass} shadow-2xl`}
          >
            <div className={`px-6 py-4 border-b ${theme.borderClass} flex items-center justify-between`}>
              <h2 className={`${theme.headingFont} text-xl`}>
                {strings.yourBag} ({cartCount})
              </h2>
              <button type="button" onClick={() => setCartOpen(false)} aria-label="Close bag" className="p-1.5 hover:opacity-70">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {cartItems.length === 0 ? (
                <p className={`text-sm ${theme.textMuted} text-center py-12`}>{strings.emptyBag}</p>
              ) : (
                cartItems.map((it) => (
                  <div key={`${it.productId}-${it.variantId}-${it.optionKey || ''}`} className={`flex gap-4 pb-4 border-b ${theme.borderClass}`}>
                    <div data-sf-media="" className="w-20 h-20 shrink-0 overflow-hidden bg-black/10">
                      <SafeImage src={it.image} alt={it.title} className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium">{it.title}</p>
                      <p className={`text-xs font-mono-tabular ${theme.textMuted}`}>{formatMoney(it.price)}</p>
                      <div className="mt-2.5 flex items-center justify-between">
                        <div data-sf-stepper="" className={`inline-flex items-center border ${theme.borderClass}`}>
                          <button
                            type="button"
                            onClick={() => updateCartQty(slug, it.productId, it.variantId, it.quantity - 1, it.optionKey)}
                            className="px-2 py-1"
                            aria-label="Decrease"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-2.5 text-xs font-mono-tabular">{it.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(slug, it.productId, it.variantId, it.quantity + 1, it.optionKey)}
                            className="px-2 py-1"
                            aria-label="Increase"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(slug, it.productId, it.variantId, it.optionKey)}
                          className={`text-xs ${theme.textMuted} hover:underline`}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {cartItems.length > 0 && (
              <div className={`p-6 border-t ${theme.borderClass} space-y-4`}>
                <div className="flex items-center justify-between text-sm">
                  <span className={theme.textMuted}>Estimated Subtotal</span>
                  <span className="font-mono-tabular font-semibold text-base">
                    {formatMoney(cartItems.reduce((s, it) => s + it.price * it.quantity, 0))}
                  </span>
                </div>
                <button
                  type="button"
                  data-sf-btn="primary"
                  onClick={() => {
                    setCartOpen(false);
                    setSubPage({ kind: 'checkout' });
                  }}
                  style={{ backgroundColor: primaryColor, color: primaryFg }}
                  className={`w-full py-3 text-xs font-semibold uppercase tracking-wider hover:opacity-90 ${btnRadius}`}
                >
                  {strings.checkout}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Interactive PhonePe / Paytm / Razorpay UPI & Wallet Checkout Modal */}
      {paymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4">
          <div
            data-sf-modal=""
            style={{ backgroundColor: theme.bgHex, color: theme.textHex }}
            className={`w-full max-w-md ${theme.pageBg} ${theme.textPrimary} rounded-xl shadow-2xl border ${theme.borderClass} overflow-hidden`}
          >
            <div
              className="px-5 py-4 text-white flex items-center justify-between"
              style={{
                backgroundColor:
                  paymentModal.session.provider === 'phonepe'
                    ? '#5F259F'
                    : paymentModal.session.provider === 'paytm'
                      ? '#002970'
                      : '#0F62FE',
              }}
            >
              <div>
                <p className="text-[11px] uppercase tracking-wider opacity-80">
                  {paymentModal.session.mode === 'sandbox' ? 'Sandbox Test Checkout' : 'Secure Live Gateway'}
                </p>
                <h3 className="text-base font-bold">{paymentModal.session.gatewayLabel}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModal(null)}
                className="p-1 rounded hover:bg-white/15"
                aria-label="Cancel payment"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div data-sf-card="" className={`flex items-center justify-between p-3.5 rounded-lg ${theme.surfaceBg} border ${theme.borderClass}`}>
                <div>
                  <p className={`text-xs ${theme.textMuted}`}>Payable to {store.name}</p>
                  <p className={`text-[11px] font-mono-tabular ${theme.textMuted}`}>
                    Order {paymentModal.session.orderNumber} · {paymentModal.session.merchantTransactionId}
                  </p>
                </div>
                <p className={`text-xl font-bold font-mono-tabular ${theme.textPrimary}`}>
                  {formatOrderAmount(paymentModal.session.amount, paymentModal.session.currency)}
                </p>
              </div>

              {/* Payment Method Tabs inside Gateway */}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['upi', 'UPI / QR', Smartphone],
                    ['wallet', paymentModal.session.provider === 'paytm' ? 'Paytm Wallet' : 'Wallet', QrCode],
                    ['card', 'RuPay / Card', ShieldCheck],
                  ] as const
                ).map(([mId, label, Icon]) => (
                  <button
                    key={mId}
                    type="button"
                    data-sf-tab=""
                    data-active={payMethodChoice === mId ? 'true' : 'false'}
                    onClick={() => setPayMethodChoice(mId)}
                    className={`p-2.5 rounded-lg border text-xs font-semibold flex flex-col items-center gap-1 ${
                      payMethodChoice === mId
                        ? 'border-current'
                        : `${theme.borderClass} ${theme.textMuted}`
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {label}
                  </button>
                ))}
              </div>

              {payMethodChoice === 'upi' && (
                <div className="space-y-2">
                  <label className={`block text-xs font-semibold ${theme.textPrimary}`}>
                    Enter UPI ID (PhonePe / Paytm / GPay / BHIM)
                  </label>
                  <input
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="yourname@ybl or yourname@paytm"
                    className={`w-full px-3 py-2 text-sm font-mono-tabular border ${theme.borderClass} bg-transparent ${btnRadius}`}
                  />
                  <div className={`p-2.5 rounded ${theme.surfaceBg} border ${theme.borderClass} text-[11px] font-mono-tabular ${theme.textMuted} break-all`}>
                    UPI Intent: {paymentModal.session.upiIntentUri}
                  </div>
                </div>
              )}

              {payMethodChoice === 'wallet' && (
                <div className={`p-3 rounded-lg ${theme.surfaceBg} border ${theme.borderClass} text-xs ${theme.textMuted} space-y-1`}>
                  <p className={`font-semibold ${theme.textPrimary}`}>Instant Wallet &amp; Postpaid Authorization</p>
                  <p>Authorizes directly via {paymentModal.session.gatewayLabel} linked mobile number ({checkoutForm.customerEmail}).</p>
                </div>
              )}

              {payMethodChoice === 'card' && (
                <div className={`p-3 rounded-lg ${theme.surfaceBg} border ${theme.borderClass} text-xs ${theme.textMuted} space-y-1`}>
                  <p className={`font-semibold ${theme.textPrimary}`}>RuPay / Visa / Mastercard (3DS 2.0)</p>
                  <p>Card tokenization &amp; RBI e-mandate verified by {paymentModal.session.gatewayLabel}.</p>
                </div>
              )}

              <div className={`text-[11px] ${theme.textMuted} flex items-center justify-between pt-1`}>
                <span>Signed: {paymentModal.session.checksumPreview}</span>
                <span className="inline-flex items-center gap-1 text-emerald-500 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" /> HMAC Verified
                </span>
              </div>

              <button
                type="button"
                data-sf-btn="primary"
                disabled={verifyingPayment}
                onClick={() => void handleConfirmGatewayPayment()}
                className={`w-full py-3 text-sm font-bold text-white transition hover:opacity-95 disabled:opacity-50 ${btnRadius}`}
                style={{
                  backgroundColor:
                    paymentModal.session.provider === 'phonepe'
                      ? '#5F259F'
                      : paymentModal.session.provider === 'paytm'
                        ? '#00BAF2'
                        : '#1875F0',
                }}
              >
                {verifyingPayment
                  ? 'Verifying Payment Signature…'
                  : `Authorize & Pay ${formatOrderAmount(paymentModal.session.amount, paymentModal.session.currency)}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  Heart,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Package,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Truck,
  User,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { formatMoney } from '../../../../shared/commerce-engine';
import { DELIVERY_PARTNERS, DIAL_CODE_OPTIONS } from '../../../../shared/markets-catalog';
import type {
  Customer,
  Order,
  Product,
  ReturnRma,
  SocialLoginProviderId,
  Store,
  SubscriptionPlanRecord,
  ThemeConfig,
} from '../../../../shared/types';
import type { UiLibraryId } from '../../../../shared/ui-libraries';

export interface ShopperAccountThemeProps {
  surfaceBg: string;
  pageBg: string;
  borderClass: string;
  textPrimary: string;
  textMuted: string;
  headingFont: string;
  bodyFont: string;
  isDark: boolean;
  primaryColor: string;
  primaryFg: string;
  accentColor: string;
  accentFg: string;
  btnRadius: string;
  cardStyle?: ThemeConfig['cardStyle'];
  uiLibrary: UiLibraryId;
}

const DEFAULT_THEME_STYLE: ShopperAccountThemeProps = {
  surfaceBg: 'bg-white',
  pageBg: 'bg-zinc-50',
  borderClass: 'border-zinc-200',
  textPrimary: 'text-zinc-900',
  textMuted: 'text-zinc-500',
  headingFont: 'font-display',
  bodyFont: 'font-sans',
  isDark: false,
  primaryColor: '#18181B',
  primaryFg: '#FFFFFF',
  accentColor: '#18181B',
  accentFg: '#FFFFFF',
  btnRadius: 'rounded-lg',
  cardStyle: 'bordered',
  uiLibrary: 'native',
};

const SOCIAL_PROVIDER_META: Record<
  SocialLoginProviderId,
  { label: string; shortLabel: string }
> = {
  google: { label: 'Continue with Google', shortLabel: 'Google' },
  facebook: { label: 'Continue with Facebook', shortLabel: 'Facebook' },
  instagram: { label: 'Continue with Instagram', shortLabel: 'Instagram' },
  x: { label: 'Continue with X', shortLabel: 'X' },
  apple: { label: 'Continue with Apple', shortLabel: 'Apple' },
};

interface TrackingResult {
  order: Order;
  tracking: {
    orderNumber: string;
    trackingNumber: string;
    carrier: string;
    status: string;
    fulfillmentStatus: string;
    steps: Array<{
      key: string;
      label: string;
      completed: boolean;
      current: boolean;
      timestamp?: string;
      detail?: string;
    }>;
    history: Order['history'];
  };
}

function SocialProviderIcon({ provider }: { provider: SocialLoginProviderId }) {
  switch (provider) {
    case 'google':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
          <path
            fill="#1877F2"
            d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.97h-1.513c-1.491 0-1.956.93-1.956 1.886v2.268h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073Z"
          />
          <path
            fill="#FFFFFF"
            d="M16.671 15.563l.532-3.49h-3.328V9.805c0-.955.465-1.886 1.956-1.886h1.513v-2.97s-1.374-.236-2.686-.236c-2.741 0-4.533 1.672-4.533 4.697v2.663H7.078v3.49h3.047V24a12.1 12.1 0 0 0 3.75 0v-8.437h2.796Z"
          />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
          <defs>
            <linearGradient id="sv-ig-social-grad" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FD5949" />
              <stop offset="50%" stopColor="#D6249F" />
              <stop offset="100%" stopColor="#285AEB" />
            </linearGradient>
          </defs>
          <rect width="24" height="24" rx="6" fill="url(#sv-ig-social-grad)" />
          <path
            fill="#FFFFFF"
            d="M12 6.865A5.135 5.135 0 1 0 17.135 12 5.133 5.133 0 0 0 12 6.865Zm0 8.468A3.333 3.333 0 1 1 15.333 12 3.339 3.339 0 0 1 12 15.333Zm6.538-8.671a1.2 1.2 0 1 1-1.2-1.2 1.197 1.197 0 0 1 1.2 1.2Z"
          />
        </svg>
      );
    case 'x':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="currentColor" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case 'apple':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="currentColor" aria-hidden="true">
          <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
        </svg>
      );
  }
}

export type ShopperPortalTab = 'orders' | 'tracking' | 'wishlist' | 'addresses' | 'returns' | 'subscriptions';

export function ShopperAccountPortal({
  store,
  activeCurrency,
  themeStyle,
  requestedTab,
  requestedTabSeq,
  authSyncKey,
  onAuthStateChange,
  wishlistProducts = [],
  onOpenProduct,
  onQuickAdd,
  onRemoveWishlist,
  onReorder,
}: {
  store: Store;
  activeCurrency: string;
  themeStyle?: ShopperAccountThemeProps;
  requestedTab?: ShopperPortalTab;
  requestedTabSeq?: number;
  authSyncKey?: number;
  onAuthStateChange?: (signedIn: boolean) => void;
  wishlistProducts?: Product[];
  onOpenProduct?: (product: Product) => void;
  onQuickAdd?: (product: Product) => void;
  onRemoveWishlist?: (productId: string) => void;
  onReorder: (order: Order) => void;
}) {
  const t = themeStyle ?? DEFAULT_THEME_STYLE;
  const isNative = t.uiLibrary === 'native';
  const cardFrameCls = isNative
    ? t.cardStyle === 'gallery'
      ? `border ${t.borderClass} shadow-sm`
      : t.cardStyle === 'technical'
        ? `border ${t.borderClass} shadow-none`
        : `border ${t.borderClass}`
    : `border ${t.borderClass}`;
  const cardRadiusCls = isNative ? 'rounded-2xl' : '';

  const defaultDial =
    DIAL_CODE_OPTIONS.find((d) => d.iso === (store.country || 'IN').toUpperCase())?.code ?? '+91';

  const tokenKey = `storevize_shopper_token_${store.slug}`;
  const [token, setToken] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(tokenKey);
    } catch {
      return null;
    }
  });
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [phoneCountryCode, setPhoneCountryCode] = useState(defaultDial);
  const [phone, setPhone] = useState('');
  const [error, setError] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('authError') || '';
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const hashRaw = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : window.location.hash;
    const hashParams = new URLSearchParams(hashRaw);
    const oauthToken = hashParams.get('shopperToken') || searchParams.get('shopperToken');
    const authErr = searchParams.get('authError') || hashParams.get('authError');
    if (oauthToken) {
      try {
        window.localStorage.setItem(tokenKey, oauthToken);
      } catch {
        // ignore
      }
      setToken(oauthToken);
    }
    if (oauthToken || authErr) {
      searchParams.delete('shopperToken');
      searchParams.delete('authError');
      hashParams.delete('shopperToken');
      hashParams.delete('authError');
      const nextSearch = searchParams.toString() ? `?${searchParams.toString()}` : '';
      const nextHash = hashParams.toString() ? `#${hashParams.toString()}` : '';
      window.history.replaceState(null, '', `${window.location.pathname}${nextSearch}${nextHash}`);
    }
  }, [tokenKey]);

  const [profile, setProfile] = useState<{
    customer: Customer;
    orders: Order[];
    returns: ReturnRma[];
    subscriptions: SubscriptionPlanRecord[];
  } | null>(null);
  const [tab, setTab] = useState<ShopperPortalTab>(requestedTab ?? 'orders');

  useEffect(() => {
    if (requestedTab) setTab(requestedTab);
  }, [requestedTab, requestedTabSeq]);

  useEffect(() => {
    if (authSyncKey === undefined) return;
    try {
      const nextTok = window.localStorage.getItem(tokenKey);
      setToken(nextTok);
      if (!nextTok) {
        setProfile(null);
        setTrackingResult(null);
      }
    } catch {
      // ignore
    }
  }, [authSyncKey, tokenKey]);

  useEffect(() => {
    onAuthStateChange?.(Boolean(token));
  }, [token, onAuthStateChange]);

  // Orders state
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  // Tracking state
  const [trackMode, setTrackMode] = useState<'order_id' | 'awb'>('order_id');
  const [trackQuery, setTrackQuery] = useState('');
  const [trackCarrier, setTrackCarrier] = useState<string>(DELIVERY_PARTNERS[0].name);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingError, setTrackingError] = useState('');
  const [trackingResult, setTrackingResult] = useState<TrackingResult | null>(null);

  // Addresses state
  const [newAddress, setNewAddress] = useState({
    label: 'Home',
    line1: '',
    city: '',
    region: '',
    postalCode: '',
    country: store.country || 'IN',
  });
  const [savingAddress, setSavingAddress] = useState(false);

  // Returns state
  const [returnReason, setReturnReason] = useState('');
  const [returnOrderId, setReturnOrderId] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);

  // Subscriptions state
  const [updatingSubId, setUpdatingSubId] = useState<string | null>(null);

  const loadProfile = useCallback(
    async (tok: string) => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch(`/api/v1/storefront/${encodeURIComponent(store.slug)}/account/me`, {
          headers: { Authorization: `Bearer ${tok}` },
        });
        if (!res.ok) {
          throw new Error('Session expired');
        }
        const data = await res.json();
        setProfile(data);
      } catch {
        setToken(null);
        setProfile(null);
        try {
          window.localStorage.removeItem(tokenKey);
        } catch {
          // ignore
        }
      } finally {
        setLoading(false);
      }
    },
    [store.slug, tokenKey],
  );

  useEffect(() => {
    if (token) {
      void loadProfile(token);
    }
  }, [token, loadProfile]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const endpoint = mode === 'login' ? 'login' : 'register';
      const res = await fetch(`/api/v1/storefront/${encodeURIComponent(store.slug)}/account/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          mode === 'login' ? { email, password } : { name, email, password, phoneCountryCode, phone },
        ),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Authentication failed.');
      try {
        window.localStorage.setItem(tokenKey, data.token);
      } catch {
        // ignore
      }
      setToken(data.token);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setToken(null);
    setProfile(null);
    setTrackingResult(null);
    try {
      window.localStorage.removeItem(tokenKey);
    } catch {
      // ignore
    }
  };

  const runTrackingLookup = async (query: string, modeChoice: 'order_id' | 'awb', carrierName: string) => {
    if (!token || !query.trim()) return;
    setTrackingLoading(true);
    setTrackingError('');
    try {
      const qs = new URLSearchParams({ query: query.trim() });
      if (modeChoice === 'awb' && carrierName) {
        qs.set('carrier', carrierName);
      }
      const res = await fetch(`/api/v1/storefront/${encodeURIComponent(store.slug)}/account/track?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Unable to track shipment.');
      setTrackingResult(data as TrackingResult);
    } catch (err) {
      setTrackingResult(null);
      setTrackingError((err as Error).message);
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runTrackingLookup(trackQuery, trackMode, trackCarrier);
  };

  const handleTrackOrderFromHistory = (order: Order) => {
    const useAwb = Boolean(order.trackingNumber);
    const nextMode = useAwb ? 'awb' : 'order_id';
    const nextQuery = useAwb ? order.trackingNumber! : order.orderNumber;
    const nextCarrier = order.carrier || trackCarrier;
    setTrackMode(nextMode);
    setTrackQuery(nextQuery);
    if (order.carrier) setTrackCarrier(order.carrier);
    setTab('tracking');
    void runTrackingLookup(nextQuery, nextMode, nextCarrier);
  };

  const handleInitiateReturnFromOrder = (order: Order) => {
    setReturnOrderId(order.id);
    setTab('returns');
  };

  const saveAddressesList = async (next: Customer['addresses']) => {
    if (!token || !profile) return;
    setError('');
    setSavingAddress(true);
    try {
      const res = await fetch(`/api/v1/storefront/${encodeURIComponent(store.slug)}/account/addresses`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ addresses: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setProfile({ ...profile, customer: data.customer });
        return true;
      }
      setError(data.message || 'Unable to update addresses.');
      return false;
    } finally {
      setSavingAddress(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const ok = await saveAddressesList([...(profile.customer.addresses || []), newAddress]);
    if (ok) {
      setNewAddress({ label: 'Home', line1: '', city: '', region: '', postalCode: '', country: store.country || 'IN' });
    }
  };

  const handleRemoveAddress = async (idx: number) => {
    if (!profile) return;
    const next = profile.customer.addresses.filter((_, i) => i !== idx);
    await saveAddressesList(next);
  };

  const handleSetDefaultAddress = async (idx: number) => {
    if (!profile || idx === 0) return;
    const chosen = profile.customer.addresses[idx];
    const rest = profile.customer.addresses.filter((_, i) => i !== idx);
    await saveAddressesList([chosen, ...rest]);
  };

  const handleRequestReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !profile || !returnOrderId) return;
    setError('');
    setSubmittingReturn(true);
    try {
      const res = await fetch(`/api/v1/storefront/${encodeURIComponent(store.slug)}/account/returns`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ orderId: returnOrderId, reason: returnReason }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setProfile({ ...profile, returns: [data.returnRequest, ...profile.returns] });
        setReturnReason('');
        setReturnOrderId('');
      } else {
        setError(data.message || 'Unable to submit return request.');
      }
    } finally {
      setSubmittingReturn(false);
    }
  };

  const handleSubscriptionAction = async (subId: string, action: 'pause' | 'resume' | 'cancel') => {
    if (!token || !profile) return;
    setError('');
    setUpdatingSubId(subId);
    try {
      const res = await fetch(
        `/api/v1/storefront/${encodeURIComponent(store.slug)}/account/subscriptions/${encodeURIComponent(subId)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ action }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setProfile({
          ...profile,
          subscriptions: profile.subscriptions.map((s) => (s.id === subId ? data.subscription : s)),
        });
      } else {
        setError(data.message || 'Unable to update subscription.');
      }
    } finally {
      setUpdatingSubId(null);
    }
  };

  const inputBaseCls = `w-full pl-9 pr-3 py-2.5 text-sm border ${t.borderClass} ${t.pageBg} ${t.textPrimary} ${t.btnRadius} placeholder:opacity-50`;

  if (!token || !profile) {
    const enabledSocials = (['google', 'facebook', 'instagram', 'x', 'apple'] as const).filter(
      (p) => store.socialLogins?.[p]?.enabled,
    );

    return (
      <div
        data-sf-hero-card=""
        className={`${t.surfaceBg} ${t.textPrimary} ${t.bodyFont} ${cardFrameCls} ${cardRadiusCls} overflow-hidden`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Brand / Benefits Column */}
          <div
            className={`lg:col-span-5 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-8 border-b lg:border-b-0 lg:border-r ${t.borderClass} relative overflow-hidden`}
            style={{
              background: `linear-gradient(145deg, color-mix(in srgb, ${t.primaryColor} ${t.isDark ? '18%' : '9%'}, transparent), color-mix(in srgb, ${t.accentColor} ${t.isDark ? '12%' : '5%'}, transparent))`,
            }}
          >
            <div className="space-y-4 relative z-10">
              <span
                data-sf-badge=""
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] border ${t.borderClass} ${t.surfaceBg} ${t.btnRadius}`}
              >
                <Sparkles className="w-3 h-3" style={{ color: t.accentColor }} />
                {store.name} Account
              </span>
              <h2 className={`${t.headingFont} text-2xl sm:text-3xl leading-tight tracking-tight`}>
                {mode === 'login' ? 'Welcome back' : `Join ${store.name}`}
              </h2>
              <p className={`text-sm ${t.textMuted} leading-relaxed`}>
                {mode === 'login'
                  ? 'Sign in to access saved shipping addresses, track orders by ID or AWB, and redeem your loyalty rewards.'
                  : 'Create your shopper account for express checkout, one-click reorders, and member-only store credit.'}
              </p>
            </div>

            <div className="space-y-3 relative z-10">
              {[
                {
                  icon: Truck,
                  title: 'Live Order & AWB Tracking',
                  desc: 'Track shipments by order ID or delivery partner AWB number in real time.',
                },
                {
                  icon: MapPin,
                  title: 'Saved Shipping Addresses',
                  desc: 'Store home and office destinations for effortless checkout.',
                },
                {
                  icon: Sparkles,
                  title: 'Loyalty Points & Credit',
                  desc: 'Earn rewards on every purchase and manage returns seamlessly.',
                },
              ].map((perk) => (
                <div key={perk.title} className="flex items-start gap-3">
                  <div
                    className={`w-8 h-8 shrink-0 flex items-center justify-center border ${t.borderClass} ${t.surfaceBg} ${t.btnRadius}`}
                  >
                    <perk.icon className="w-4 h-4" style={{ color: t.isDark ? t.accentColor : t.primaryColor }} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">{perk.title}</div>
                    <div className={`text-xs ${t.textMuted} leading-snug`}>{perk.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Auth Form Column */}
          <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 space-y-6">
            {/* Mode Switcher */}
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div>
                <h3 className={`${t.headingFont} text-xl`}>
                  {mode === 'login' ? 'Sign In' : 'Create Account'}
                </h3>
                <p className={`text-xs ${t.textMuted} mt-0.5`}>
                  {mode === 'login'
                    ? 'Enter your credentials to continue'
                    : 'Fill in your details to get started'}
                </p>
              </div>
              <div
                className={`inline-flex p-1 border ${t.borderClass} ${t.pageBg} ${t.btnRadius} gap-1`}
                role="tablist"
                aria-label="Account authentication mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  data-sf-tab=""
                  data-active={mode === 'login' ? 'true' : 'false'}
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  style={
                    isNative && mode === 'login'
                      ? { backgroundColor: t.primaryColor, color: t.primaryFg, borderColor: t.primaryColor }
                      : undefined
                  }
                  className={`px-3.5 py-1.5 text-xs font-medium border transition ${t.btnRadius} ${
                    mode === 'login' ? '' : `border-transparent ${t.textMuted} hover:opacity-100`
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  data-sf-tab=""
                  data-active={mode === 'register' ? 'true' : 'false'}
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  style={
                    isNative && mode === 'register'
                      ? { backgroundColor: t.primaryColor, color: t.primaryFg, borderColor: t.primaryColor }
                      : undefined
                  }
                  className={`px-3.5 py-1.5 text-xs font-medium border transition ${t.btnRadius} ${
                    mode === 'register' ? '' : `border-transparent ${t.textMuted} hover:opacity-100`
                  }`}
                >
                  Create Account
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className={`px-3.5 py-2.5 text-xs border ${t.btnRadius} ${
                  t.isDark
                    ? 'bg-red-950/60 border-red-800/70 text-red-200'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {error}
              </div>
            )}

            <form onSubmit={handleAuth} className="space-y-4">
              {mode === 'register' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label htmlFor="sf-auth-name" className="block text-xs font-medium">
                      Full Name
                    </label>
                    <div className="relative">
                      <User
                        className={`w-4 h-4 ${t.textMuted} absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none`}
                      />
                      <input
                        id="sf-auth-name"
                        type="text"
                        required
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Nadia Lindqvist"
                        className={inputBaseCls}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="sf-auth-phone" className="block text-xs font-medium">
                      Phone <span className={`font-normal ${t.textMuted}`}>(optional)</span>
                    </label>
                    <div className="flex gap-1.5">
                      <select
                        aria-label="Phone country dial code"
                        value={phoneCountryCode}
                        onChange={(e) => setPhoneCountryCode(e.target.value)}
                        className={`w-28 shrink-0 px-2 py-2.5 text-xs border ${t.borderClass} ${t.pageBg} ${t.textPrimary} ${t.btnRadius}`}
                      >
                        {DIAL_CODE_OPTIONS.map((d) => (
                          <option key={`${d.iso}-${d.code}`} value={d.code}>
                            {d.flag} {d.code} ({d.iso})
                          </option>
                        ))}
                      </select>
                      <input
                        id="sf-auth-phone"
                        type="tel"
                        autoComplete="tel-national"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="98765 43210"
                        className={`flex-1 min-w-0 px-3 py-2.5 text-sm border ${t.borderClass} ${t.pageBg} ${t.textPrimary} ${t.btnRadius} placeholder:opacity-50`}
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="sf-auth-email" className="block text-xs font-medium">
                  Email Address
                </label>
                <div className="relative">
                  <Mail
                    className={`w-4 h-4 ${t.textMuted} absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none`}
                  />
                  <input
                    id="sf-auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={inputBaseCls}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="sf-auth-password" className="block text-xs font-medium">
                  Password
                </label>
                <div className="relative">
                  <Lock
                    className={`w-4 h-4 ${t.textMuted} absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none`}
                  />
                  <input
                    id="sf-auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className={`w-full pl-9 pr-10 py-2.5 text-sm border ${t.borderClass} ${t.pageBg} ${t.textPrimary} ${t.btnRadius} placeholder:opacity-50`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-1 ${t.textMuted} hover:opacity-100 transition`}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                data-sf-btn="primary"
                style={{ backgroundColor: t.primaryColor, color: t.primaryFg }}
                className={`w-full py-2.5 px-4 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition ${t.btnRadius}`}
              >
                <span>
                  {loading
                    ? 'Please wait…'
                    : mode === 'login'
                      ? 'Sign In'
                      : 'Create Account'}
                </span>
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            {enabledSocials.length > 0 && (
              <div className="space-y-3.5 pt-1">
                <div className="relative flex items-center">
                  <div className={`flex-grow border-t ${t.borderClass}`} />
                  <span className={`shrink-0 px-3 text-[11px] uppercase tracking-wider ${t.textMuted}`}>
                    Or continue with
                  </span>
                  <div className={`flex-grow border-t ${t.borderClass}`} />
                </div>
                <div
                  className={`grid gap-2.5 ${
                    enabledSocials.length === 1
                      ? 'grid-cols-1'
                      : enabledSocials.length === 2
                        ? 'grid-cols-1 sm:grid-cols-2'
                        : 'grid-cols-2 sm:grid-cols-3'
                  }`}
                >
                  {enabledSocials.map((pid) => {
                    const meta = SOCIAL_PROVIDER_META[pid];
                    return (
                      <a
                        key={pid}
                        href={`/api/v1/storefront/${encodeURIComponent(store.slug)}/auth/${pid}/start`}
                        data-sf-btn="outline"
                        aria-label={meta.label}
                        className={`inline-flex items-center justify-center gap-2 px-3.5 py-2.5 border ${t.borderClass} ${t.pageBg} ${t.textPrimary} text-xs font-medium hover:opacity-85 transition ${t.btnRadius}`}
                      >
                        <SocialProviderIcon provider={pid} />
                        <span>{enabledSocials.length <= 2 ? meta.label : meta.shortLabel}</span>
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            <div className={`pt-2 border-t ${t.borderClass} text-center text-xs ${t.textMuted}`}>
              {mode === 'login' ? (
                <>
                  New to {store.name}?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError('');
                    }}
                    className="font-semibold underline underline-offset-4 hover:opacity-80"
                    style={{ color: t.isDark ? t.accentColor : t.primaryColor }}
                  >
                    Create an account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                    }}
                    className="font-semibold underline underline-offset-4 hover:opacity-80"
                    style={{ color: t.isDark ? t.accentColor : t.primaryColor }}
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const filteredOrders = profile.orders.filter((o) => {
    const matchesStatus = orderStatusFilter === 'all' || o.status === orderStatusFilter;
    const q = orderSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      o.orderNumber.toLowerCase().includes(q) ||
      o.id.toLowerCase().includes(q) ||
      (o.trackingNumber || '').toLowerCase().includes(q) ||
      o.items.some((i) => i.title.toLowerCase().includes(q));
    return matchesStatus && matchesSearch;
  });

  const statusToneClass = (status: string) => {
    if (status === 'delivered' || status === 'active' || status === 'refunded' || status === 'approved') {
      return t.isDark
        ? 'bg-emerald-950/60 border-emerald-800/60 text-emerald-300'
        : 'bg-emerald-50 border-emerald-200 text-emerald-700';
    }
    if (status === 'cancelled' || status === 'rejected' || status === 'past_due') {
      return t.isDark
        ? 'bg-red-950/60 border-red-800/60 text-red-300'
        : 'bg-red-50 border-red-200 text-red-700';
    }
    if (status === 'shipped' || status === 'processing' || status === 'confirmed') {
      return t.isDark
        ? 'bg-sky-950/60 border-sky-800/60 text-sky-300'
        : 'bg-sky-50 border-sky-200 text-sky-700';
    }
    return t.isDark
      ? 'bg-amber-950/60 border-amber-800/60 text-amber-300'
      : 'bg-amber-50 border-amber-200 text-amber-700';
  };

  const initials = profile.customer.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('') || 'U';

  return (
    <div
      data-sf-hero-card=""
      className={`${cardRadiusCls} ${cardFrameCls} ${t.surfaceBg} ${t.textPrimary} ${t.bodyFont} p-6 sm:p-8 space-y-6`}
    >
      {/* Customer Header */}
      <div className={`flex flex-wrap items-center justify-between gap-4 border-b ${t.borderClass} pb-5`}>
        <div className="flex items-center gap-3.5">
          <div
            className={`w-11 h-11 shrink-0 flex items-center justify-center font-semibold text-sm ${t.btnRadius}`}
            style={{ backgroundColor: t.primaryColor, color: t.primaryFg }}
          >
            {initials}
          </div>
          <div>
            <h3 className={`${t.headingFont} text-xl font-semibold`}>{profile.customer.name}</h3>
            <p className={`text-xs ${t.textMuted}`}>
              {profile.customer.email}
              {profile.customer.phone && (
                <>
                  {' · '}
                  {profile.customer.phoneCountryCode ? `${profile.customer.phoneCountryCode} ` : ''}
                  {profile.customer.phone}
                </>
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            data-sf-badge=""
            className={`px-3 py-1.5 ${t.btnRadius} border text-xs font-medium flex items-center gap-1.5 ${
              t.isDark
                ? 'bg-amber-950/50 border-amber-800/60 text-amber-200'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {profile.customer.loyaltyPoints} Loyalty Pts
          </div>
          <div
            data-sf-badge=""
            className={`px-3 py-1.5 ${t.btnRadius} border text-xs font-medium ${
              t.isDark
                ? 'bg-emerald-950/50 border-emerald-800/60 text-emerald-200'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            Credit: {formatMoney(profile.customer.storeCredit, store.defaultCurrency)}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            data-sf-btn="outline"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 ${t.btnRadius} border ${t.borderClass} text-xs font-medium hover:opacity-80 transition`}
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className={`px-3.5 py-2.5 text-xs border ${t.btnRadius} ${
            t.isDark
              ? 'bg-red-950/60 border-red-800/70 text-red-200'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {error}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Shopper account sections">
        {(
          [
            ['orders', `Orders (${profile.orders.length})`, Package],
            ['tracking', 'Tracking', Truck],
            ['wishlist', `Wishlist (${wishlistProducts.length})`, Heart],
            ['addresses', `Addresses (${profile.customer.addresses.length})`, MapPin],
            ['returns', `Returns (${profile.returns.length})`, RotateCcw],
            ['subscriptions', `Subscriptions (${profile.subscriptions.length})`, RefreshCw],
          ] as const
        ).map(([id, label, Icon]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              data-sf-tab=""
              data-active={active ? 'true' : 'false'}
              onClick={() => {
                setTab(id);
                setError('');
              }}
              style={
                isNative && active
                  ? { backgroundColor: t.primaryColor, color: t.primaryFg, borderColor: t.primaryColor }
                  : undefined
              }
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 ${t.btnRadius} text-xs font-medium border ${t.borderClass} transition ${
                active ? '' : 'hover:opacity-80'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {/* 1. ORDERS TAB */}
      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className={`w-4 h-4 ${t.textMuted} absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none`} />
              <input
                type="search"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search by order #, AWB, or product…"
                className={`w-full pl-9 pr-3 py-2 text-xs border ${t.borderClass} ${t.pageBg} ${t.textPrimary} ${t.btnRadius}`}
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['all', 'pending', 'processing', 'shipped', 'delivered', 'cancelled'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setOrderStatusFilter(st)}
                  className={`px-2.5 py-1.5 text-[11px] font-medium capitalize border ${t.borderClass} ${t.btnRadius} ${
                    orderStatusFilter === st ? 'font-semibold opacity-100' : `${t.textMuted} opacity-75 hover:opacity-100`
                  }`}
                  style={
                    orderStatusFilter === st
                      ? { borderColor: t.primaryColor, color: t.isDark ? t.accentColor : t.primaryColor }
                      : undefined
                  }
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className={`p-8 text-center border ${t.borderClass} ${t.pageBg} ${t.btnRadius} space-y-2`}>
              <Package className={`w-7 h-7 mx-auto ${t.textMuted}`} />
              <p className={`text-sm ${t.textMuted}`}>
                {profile.orders.length === 0
                  ? 'No orders placed with this account yet.'
                  : 'No orders match your current search or filter.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((o) => {
                const isExpanded = expandedOrderId === o.id;
                return (
                  <div
                    key={o.id}
                    data-sf-card=""
                    className={`${t.pageBg} border ${t.borderClass} ${t.btnRadius} p-4 sm:p-5 space-y-3.5`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tabular font-semibold text-sm">Order #{o.orderNumber}</span>
                          <span
                            data-sf-badge=""
                            className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider border rounded-full ${statusToneClass(o.status)}`}
                          >
                            {o.status}
                          </span>
                          <span
                            data-sf-badge=""
                            className={`px-2 py-0.5 text-[10px] font-medium capitalize border ${t.borderClass} ${t.surfaceBg} rounded-full`}
                          >
                            Payment: {o.paymentStatus}
                          </span>
                        </div>
                        <div className={`text-xs ${t.textMuted}`}>
                          Placed {new Date(o.createdAt).toLocaleDateString()} · {o.items.length} item(s)
                          {o.trackingNumber ? ` · AWB: ${o.trackingNumber}` : ''}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono-tabular font-semibold text-base">
                          {formatMoney(o.total, o.currency || activeCurrency)}
                        </div>
                        <div className={`text-[11px] ${t.textMuted}`}>{o.shippingMethod}</div>
                      </div>
                    </div>

                    {/* Compact Items Preview */}
                    <div className={`text-xs ${t.textMuted} flex flex-wrap gap-x-4 gap-y-1`}>
                      {o.items.map((item, idx) => (
                        <span key={idx}>
                          {item.title} <strong className={t.textPrimary}>×{item.quantity}</strong>
                        </span>
                      ))}
                    </div>

                    {/* Action Bar */}
                    <div className={`pt-3 border-t ${t.borderClass} flex flex-wrap items-center justify-between gap-2`}>
                      <button
                        type="button"
                        onClick={() => setExpandedOrderId(isExpanded ? null : o.id)}
                        className={`inline-flex items-center gap-1 text-xs font-medium ${t.textMuted} hover:opacity-100`}
                      >
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        {isExpanded ? 'Hide Details' : 'Order Details'}
                      </button>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          data-sf-btn="outline"
                          onClick={() => handleTrackOrderFromHistory(o)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 ${t.btnRadius} border ${t.borderClass} ${t.surfaceBg} text-xs font-medium hover:opacity-80 transition`}
                        >
                          <Truck className="w-3.5 h-3.5" /> Track Order
                        </button>
                        {o.status !== 'cancelled' && (
                          <button
                            type="button"
                            data-sf-btn="outline"
                            onClick={() => handleInitiateReturnFromOrder(o)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 ${t.btnRadius} border ${t.borderClass} ${t.surfaceBg} text-xs font-medium hover:opacity-80 transition`}
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Initiate Return
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onReorder(o)}
                          data-sf-btn="primary"
                          style={{ backgroundColor: t.primaryColor, color: t.primaryFg }}
                          className={`px-3 py-1.5 ${t.btnRadius} text-xs font-medium hover:opacity-90 transition`}
                        >
                          One-Click Reorder
                        </button>
                      </div>
                    </div>

                    {/* Expanded Order Details */}
                    {isExpanded && (
                      <div className={`pt-3 border-t ${t.borderClass} grid grid-cols-1 md:grid-cols-12 gap-4 text-xs`}>
                        <div className="md:col-span-7 space-y-2">
                          <div className="font-semibold uppercase tracking-wider text-[10px] opacity-70">
                            Line Items
                          </div>
                          {o.items.map((it, idx) => (
                            <div key={idx} className={`flex items-center justify-between py-1.5 border-b ${t.borderClass} last:border-b-0`}>
                              <div>
                                <div className="font-medium">{it.title}</div>
                                <div className={t.textMuted}>
                                  SKU: {it.sku} · Qty {it.quantity} × {formatMoney(it.unitPrice, o.currency || activeCurrency)}
                                </div>
                              </div>
                              <div className="font-mono-tabular font-semibold">
                                {formatMoney(it.lineTotal, o.currency || activeCurrency)}
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="md:col-span-5 space-y-3">
                          <div>
                            <div className="font-semibold uppercase tracking-wider text-[10px] opacity-70 mb-1">
                              Shipping Destination
                            </div>
                            <div className={t.textMuted}>
                              {o.shippingAddress.line1}, {o.shippingAddress.city}, {o.shippingAddress.region}{' '}
                              {o.shippingAddress.postalCode} · {o.shippingAddress.country}
                            </div>
                            {o.carrier && (
                              <div className="mt-1 font-medium">
                                Carrier: {o.carrier} {o.trackingNumber ? `(${o.trackingNumber})` : ''}
                              </div>
                            )}
                          </div>
                          <div className={`p-3 border ${t.borderClass} ${t.surfaceBg} ${t.btnRadius} space-y-1`}>
                            <div className="flex justify-between">
                              <span className={t.textMuted}>Subtotal</span>
                              <span className="font-mono-tabular">{formatMoney(o.subtotal, o.currency || activeCurrency)}</span>
                            </div>
                            {o.discountTotal > 0 && (
                              <div className="flex justify-between text-emerald-600">
                                <span>Discount {o.discountCode ? `(${o.discountCode})` : ''}</span>
                                <span className="font-mono-tabular">-{formatMoney(o.discountTotal, o.currency || activeCurrency)}</span>
                              </div>
                            )}
                            <div className="flex justify-between">
                              <span className={t.textMuted}>Shipping</span>
                              <span className="font-mono-tabular">{formatMoney(o.shippingTotal, o.currency || activeCurrency)}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className={t.textMuted}>Tax</span>
                              <span className="font-mono-tabular">{formatMoney(o.taxTotal, o.currency || activeCurrency)}</span>
                            </div>
                            <div className={`flex justify-between font-semibold pt-1 border-t ${t.borderClass}`}>
                              <span>Total ({o.paymentProvider})</span>
                              <span className="font-mono-tabular">{formatMoney(o.total, o.currency || activeCurrency)}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 2. TRACKING TAB */}
      {tab === 'tracking' && (
        <div className="space-y-5">
          <div className={`p-4 sm:p-5 border ${t.borderClass} ${t.pageBg} ${t.btnRadius} space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className={`${t.headingFont} text-base font-semibold`}>Track Your Shipment</h4>
                <p className={`text-xs ${t.textMuted}`}>
                  Look up real-time shipment milestones using your Order ID or Delivery Partner AWB number.
                </p>
              </div>
              <div className={`inline-flex p-1 border ${t.borderClass} ${t.surfaceBg} ${t.btnRadius} gap-1`}>
                <button
                  type="button"
                  onClick={() => setTrackMode('order_id')}
                  className={`px-3 py-1 text-xs font-medium ${t.btnRadius} ${
                    trackMode === 'order_id' ? '' : t.textMuted
                  }`}
                  style={
                    trackMode === 'order_id'
                      ? { backgroundColor: t.primaryColor, color: t.primaryFg }
                      : undefined
                  }
                >
                  By Order ID
                </button>
                <button
                  type="button"
                  onClick={() => setTrackMode('awb')}
                  className={`px-3 py-1 text-xs font-medium ${t.btnRadius} ${
                    trackMode === 'awb' ? '' : t.textMuted
                  }`}
                  style={
                    trackMode === 'awb'
                      ? { backgroundColor: t.primaryColor, color: t.primaryFg }
                      : undefined
                  }
                >
                  By AWB Number
                </button>
              </div>
            </div>

            <form onSubmit={handleTrackSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              {trackMode === 'awb' && (
                <select
                  value={trackCarrier}
                  onChange={(e) => setTrackCarrier(e.target.value)}
                  aria-label="Delivery Partner"
                  className={`sm:col-span-4 px-3 py-2.5 text-xs border ${t.borderClass} ${t.surfaceBg} ${t.textPrimary} ${t.btnRadius}`}
                >
                  {DELIVERY_PARTNERS.map((dp) => (
                    <option key={dp.id} value={dp.name}>
                      {dp.name}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                required
                value={trackQuery}
                onChange={(e) => setTrackQuery(e.target.value)}
                placeholder={
                  trackMode === 'awb'
                    ? 'Enter AWB / Tracking Number (e.g. DL123456789IN)'
                    : 'Enter Order Number or ID (e.g. SV-1001)'
                }
                className={`${trackMode === 'awb' ? 'sm:col-span-5' : 'sm:col-span-9'} px-3.5 py-2.5 text-xs border ${t.borderClass} ${t.surfaceBg} ${t.textPrimary} ${t.btnRadius}`}
              />
              <button
                type="submit"
                disabled={trackingLoading}
                data-sf-btn="primary"
                style={{ backgroundColor: t.primaryColor, color: t.primaryFg }}
                className={`sm:col-span-3 py-2.5 px-4 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${t.btnRadius} disabled:opacity-60`}
              >
                <Search className="w-3.5 h-3.5" />
                {trackingLoading ? 'Tracking…' : 'Track Shipment'}
              </button>
            </form>

            {profile.orders.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className={`text-[11px] ${t.textMuted}`}>Recent orders:</span>
                {profile.orders.slice(0, 5).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => handleTrackOrderFromHistory(o)}
                    className={`px-2.5 py-1 text-[11px] font-mono-tabular border ${t.borderClass} ${t.surfaceBg} ${t.btnRadius} hover:opacity-80`}
                  >
                    #{o.orderNumber}
                  </button>
                ))}
              </div>
            )}
          </div>

          {trackingError && (
            <div
              role="alert"
              className={`px-3.5 py-2.5 text-xs border ${t.btnRadius} ${
                t.isDark ? 'bg-red-950/60 border-red-800/70 text-red-200' : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {trackingError}
            </div>
          )}

          {trackingResult && (
            <div className={`p-5 border ${t.borderClass} ${t.pageBg} ${t.btnRadius} space-y-5`}>
              <div className={`flex flex-wrap items-center justify-between gap-3 pb-4 border-b ${t.borderClass}`}>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular font-semibold text-base">
                      Order #{trackingResult.tracking.orderNumber}
                    </span>
                    <span
                      data-sf-badge=""
                      className={`px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider border rounded-full ${statusToneClass(trackingResult.tracking.status)}`}
                    >
                      {trackingResult.tracking.status}
                    </span>
                  </div>
                  <p className={`text-xs ${t.textMuted} mt-1`}>
                    Carrier: <strong className={t.textPrimary}>{trackingResult.tracking.carrier}</strong>
                    {trackingResult.tracking.trackingNumber && (
                      <>
                        {' · AWB: '}
                        <span className="font-mono-tabular font-semibold">{trackingResult.tracking.trackingNumber}</span>
                      </>
                    )}
                  </p>
                </div>
                <div className={`text-xs ${t.textMuted} text-right`}>
                  <div>
                    Destination: {trackingResult.order.shippingAddress.city}, {trackingResult.order.shippingAddress.country}
                  </div>
                  <div>{trackingResult.order.items.length} item(s)</div>
                </div>
              </div>

              {/* Visual Timeline */}
              <div className="space-y-3">
                {trackingResult.tracking.steps.map((step, idx) => (
                  <div key={step.key} className="flex items-start gap-3">
                    <div className="flex flex-col items-center">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center border ${
                          step.completed ? '' : `${t.borderClass} ${t.surfaceBg} ${t.textMuted}`
                        }`}
                        style={
                          step.completed
                            ? { backgroundColor: t.primaryColor, color: t.primaryFg, borderColor: t.primaryColor }
                            : undefined
                        }
                      >
                        {step.completed ? <CheckCircle2 className="w-4 h-4" /> : <Clock className="w-3.5 h-3.5" />}
                      </div>
                      {idx < trackingResult.tracking.steps.length - 1 && (
                        <div className={`w-px h-6 ${t.borderClass} border-l my-0.5`} />
                      )}
                    </div>
                    <div className="pt-0.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`text-xs font-semibold ${step.completed ? '' : t.textMuted}`}>
                          {step.label}
                        </span>
                        {step.timestamp && (
                          <span className={`text-[11px] font-mono-tabular ${t.textMuted}`}>
                            {new Date(step.timestamp).toLocaleString()}
                          </span>
                        )}
                      </div>
                      {step.detail && <p className={`text-xs ${t.textMuted} mt-0.5`}>{step.detail}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. WISHLIST TAB */}
      {tab === 'wishlist' && (
        <div className="space-y-4">
          {wishlistProducts.length === 0 ? (
            <div className={`p-8 text-center border ${t.borderClass} ${t.pageBg} ${t.btnRadius} space-y-2`}>
              <Heart className={`w-7 h-7 mx-auto ${t.textMuted}`} />
              <p className={`text-sm ${t.textMuted}`}>
                Your wishlist is empty. Tap the heart icon on any product to save it here for quick access.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {wishlistProducts.map((p) => (
                <div
                  key={p.id}
                  data-sf-card=""
                  className={`${t.pageBg} border ${t.borderClass} ${t.btnRadius} p-3.5 flex items-center justify-between gap-3`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {p.images?.[0] ? (
                      <img
                        src={p.images[0]}
                        alt={p.title}
                        className={`w-14 h-14 object-cover shrink-0 border ${t.borderClass} ${t.btnRadius}`}
                      />
                    ) : (
                      <div
                        className={`w-14 h-14 shrink-0 border ${t.borderClass} ${t.surfaceBg} ${t.btnRadius} flex items-center justify-center`}
                      >
                        <Package className={`w-5 h-5 ${t.textMuted}`} />
                      </div>
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => onOpenProduct?.(p)}
                        className="text-sm font-medium truncate block hover:underline text-left"
                      >
                        {p.title}
                      </button>
                      <p className={`text-xs font-mono-tabular ${t.textMuted}`}>
                        {formatMoney(p.price, store.defaultCurrency)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onQuickAdd && (
                      <button
                        type="button"
                        data-sf-btn="primary"
                        onClick={() => onQuickAdd(p)}
                        style={{ backgroundColor: t.primaryColor, color: t.primaryFg }}
                        className={`px-3 py-1.5 text-xs font-medium hover:opacity-90 transition ${t.btnRadius}`}
                      >
                        Add
                      </button>
                    )}
                    {onRemoveWishlist && (
                      <button
                        type="button"
                        data-sf-btn="outline"
                        onClick={() => onRemoveWishlist(p.id)}
                        aria-label={`Remove ${p.title} from wishlist`}
                        className={`p-1.5 border ${t.borderClass} ${t.surfaceBg} ${t.textMuted} hover:opacity-100 transition ${t.btnRadius}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. ADDRESSES TAB */}
      {tab === 'addresses' && (
        <div className="space-y-5">
          {profile.customer.addresses.length === 0 ? (
            <div className={`p-6 text-center border ${t.borderClass} ${t.pageBg} ${t.btnRadius} text-xs ${t.textMuted}`}>
              No saved addresses yet. Add a shipping address below for faster checkout.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {profile.customer.addresses.map((a, idx) => (
                <div
                  key={idx}
                  className={`${t.pageBg} border ${t.borderClass} ${t.btnRadius} p-4 text-xs flex flex-col justify-between gap-3`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5" style={{ color: t.isDark ? t.accentColor : t.primaryColor }} />
                        {a.label}
                      </span>
                      {idx === 0 && (
                        <span
                          data-sf-badge=""
                          className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                          style={{ backgroundColor: t.primaryColor, color: t.primaryFg }}
                        >
                          Default
                        </span>
                      )}
                    </div>
                    <div>{a.line1}</div>
                    <div className={t.textMuted}>
                      {a.city}, {a.region} {a.postalCode} · {a.country}
                    </div>
                  </div>
                  <div className={`pt-2 border-t ${t.borderClass} flex items-center justify-between gap-2`}>
                    {idx > 0 ? (
                      <button
                        type="button"
                        disabled={savingAddress}
                        onClick={() => void handleSetDefaultAddress(idx)}
                        className="text-[11px] font-medium underline underline-offset-4 hover:opacity-80"
                      >
                        Set as Default
                      </button>
                    ) : (
                      <span className={`text-[11px] ${t.textMuted}`}>Primary shipping address</span>
                    )}
                    <button
                      type="button"
                      disabled={savingAddress}
                      onClick={() => void handleRemoveAddress(idx)}
                      className="inline-flex items-center gap-1 text-[11px] text-red-500 hover:opacity-80"
                    >
                      <Trash2 className="w-3 h-3" /> Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleAddAddress} className={`p-4 border ${t.borderClass} ${t.pageBg} ${t.btnRadius} space-y-3`}>
            <div className="text-xs font-semibold flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Add New Address
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                placeholder="Label (e.g. Home, Office)"
                value={newAddress.label}
                onChange={(e) => setNewAddress({ ...newAddress, label: e.target.value })}
                className={`px-3 py-2 ${t.btnRadius} border ${t.borderClass} ${t.surfaceBg} ${t.textPrimary} text-xs`}
              />
              <input
                type="text"
                required
                placeholder="Street address"
                value={newAddress.line1}
                onChange={(e) => setNewAddress({ ...newAddress, line1: e.target.value })}
                className={`sm:col-span-2 px-3 py-2 ${t.btnRadius} border ${t.borderClass} ${t.surfaceBg} ${t.textPrimary} text-xs`}
              />
              <input
                type="text"
                required
                placeholder="City"
                value={newAddress.city}
                onChange={(e) => setNewAddress({ ...newAddress, city: e.target.value })}
                className={`px-3 py-2 ${t.btnRadius} border ${t.borderClass} ${t.surfaceBg} ${t.textPrimary} text-xs`}
              />
              <input
                type="text"
                required
                placeholder="State / Region"
                value={newAddress.region}
                onChange={(e) => setNewAddress({ ...newAddress, region: e.target.value })}
                className={`px-3 py-2 ${t.btnRadius} border ${t.borderClass} ${t.surfaceBg} ${t.textPrimary} text-xs`}
              />
              <input
                type="text"
                required
                placeholder="Postal Code"
                value={newAddress.postalCode}
                onChange={(e) => setNewAddress({ ...newAddress, postalCode: e.target.value })}
                className={`px-3 py-2 ${t.btnRadius} border ${t.borderClass} ${t.surfaceBg} ${t.textPrimary} text-xs`}
              />
            </div>
            <button
              type="submit"
              disabled={savingAddress}
              data-sf-btn="primary"
              style={{ backgroundColor: t.primaryColor, color: t.primaryFg }}
              className={`w-full py-2 ${t.btnRadius} text-xs font-semibold hover:opacity-90 disabled:opacity-60 transition`}
            >
              {savingAddress ? 'Saving…' : 'Save New Address'}
            </button>
          </form>
        </div>
      )}

      {/* 4. RETURNS TAB */}
      {tab === 'returns' && (
        <div className="space-y-5">
          {profile.orders.length > 0 && (
            <form onSubmit={handleRequestReturn} className={`p-4 border ${t.borderClass} ${t.pageBg} ${t.btnRadius} space-y-3`}>
              <div className="text-xs font-semibold">Initiate a Return / RMA</div>
              <div className="flex flex-wrap gap-1.5">
                {['Damaged item', 'Wrong size / variant', 'Not as described', 'Changed mind'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setReturnReason(preset)}
                    className={`px-2.5 py-1 text-[11px] border ${t.borderClass} ${t.surfaceBg} ${t.btnRadius} hover:opacity-80`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <select
                  required
                  value={returnOrderId}
                  onChange={(e) => setReturnOrderId(e.target.value)}
                  className={`sm:col-span-4 px-3 py-2 ${t.btnRadius} border ${t.borderClass} ${t.surfaceBg} ${t.textPrimary} text-xs`}
                >
                  <option value="">Select order to return…</option>
                  {profile.orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      #{o.orderNumber} ({formatMoney(o.total, o.currency || activeCurrency)})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  placeholder="Describe reason for return…"
                  className={`sm:col-span-5 px-3 py-2 ${t.btnRadius} border ${t.borderClass} ${t.surfaceBg} ${t.textPrimary} text-xs`}
                />
                <button
                  type="submit"
                  disabled={submittingReturn}
                  data-sf-btn="primary"
                  style={{ backgroundColor: t.primaryColor, color: t.primaryFg }}
                  className={`sm:col-span-3 px-4 py-2 ${t.btnRadius} text-xs font-semibold hover:opacity-90 disabled:opacity-60 transition`}
                >
                  {submittingReturn ? 'Submitting…' : 'Submit Return'}
                </button>
              </div>
            </form>
          )}

          {profile.returns.length === 0 ? (
            <div className={`p-6 text-center border ${t.borderClass} ${t.pageBg} ${t.btnRadius} text-xs ${t.textMuted}`}>
              No return requests submitted yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {profile.returns.map((r) => (
                <div
                  key={r.id}
                  className={`${t.pageBg} border ${t.borderClass} ${t.btnRadius} p-4 flex flex-wrap items-center justify-between gap-3 text-xs`}
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold">
                      {r.rmaNumber || `RMA #${r.orderNumber}`} · Order #{r.orderNumber}
                    </div>
                    <div className={t.textMuted}>
                      {r.reason} · {new Date(r.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-tabular font-semibold">
                      {formatMoney(r.refundAmount, activeCurrency)}
                    </span>
                    <span
                      data-sf-badge=""
                      className={`px-2.5 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wider ${statusToneClass(r.status)}`}
                    >
                      {r.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. SUBSCRIPTIONS TAB */}
      {tab === 'subscriptions' && (
        <div className="space-y-3">
          {profile.subscriptions.length === 0 ? (
            <div className={`p-6 text-center border ${t.borderClass} ${t.pageBg} ${t.btnRadius} text-xs ${t.textMuted}`}>
              No active subscriptions on your account.
            </div>
          ) : (
            profile.subscriptions.map((s) => {
              const busy = updatingSubId === s.id;
              return (
                <div
                  key={s.id}
                  className={`${t.pageBg} border ${t.borderClass} ${t.btnRadius} p-4 flex flex-wrap items-center justify-between gap-4 text-xs`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm">{s.productTitle}</span>
                      <span
                        data-sf-badge=""
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wider ${statusToneClass(s.status)}`}
                      >
                        {s.status}
                      </span>
                    </div>
                    <div className={t.textMuted}>
                      {formatMoney(s.price, s.currency || activeCurrency)} / {s.interval} · Next billing:{' '}
                      {new Date(s.nextBillingDate).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {s.status === 'active' && (
                      <button
                        type="button"
                        disabled={busy}
                        data-sf-btn="outline"
                        onClick={() => void handleSubscriptionAction(s.id, 'pause')}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 ${t.btnRadius} border ${t.borderClass} ${t.surfaceBg} text-xs font-medium hover:opacity-80 disabled:opacity-50`}
                      >
                        <Pause className="w-3 h-3" /> Pause
                      </button>
                    )}
                    {(s.status === 'paused' || s.status === 'cancelled') && (
                      <button
                        type="button"
                        disabled={busy}
                        data-sf-btn="primary"
                        onClick={() => void handleSubscriptionAction(s.id, 'resume')}
                        style={{ backgroundColor: t.primaryColor, color: t.primaryFg }}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 ${t.btnRadius} text-xs font-medium hover:opacity-90 disabled:opacity-50`}
                      >
                        <Play className="w-3 h-3" /> Resume
                      </button>
                    )}
                    {s.status !== 'cancelled' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSubscriptionAction(s.id, 'cancel')}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 ${t.btnRadius} border border-red-300 dark:border-red-800/70 text-red-600 dark:text-red-400 text-xs font-medium hover:opacity-80 disabled:opacity-50`}
                      >
                        <XCircle className="w-3 h-3" /> Cancel
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

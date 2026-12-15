import { create } from 'zustand';
import { setAuthToken } from '../lib/api';
import { DEFAULT_CURRENCIES, STORAGE_KEYS, UI_DEFAULTS } from '../../../shared/constants';
import type { CurrencyRate, PlatformRole, Store, StoreRole } from '../../../shared/types';

export type AppView =
  | { name: 'landing' }
  | { name: 'auth'; mode?: 'login' | 'register' | 'reset-confirm'; resetToken?: string }
  | { name: 'onboarding' }
  | { name: 'admin'; section: AdminSection }
  | { name: 'storefront'; slug: string; previewFromAdmin?: boolean }
  | { name: 'platform' }
  | { name: 'docs'; chapterId?: string; returnToAdminSection?: AdminSection };

export type AdminSection =
  | 'overview'
  | 'catalog'
  | 'orders'
  | 'pos'
  | 'inventory'
  | 'customers'
  | 'marketing'
  | 'b2b'
  | 'themes'
  | 'domains'
  | 'connectors'
  | 'integrations'
  | 'settings';

export interface SessionUser {
  id: string;
  tenantId: string;
  email: string;
  name: string;
  emailVerified: boolean;
  platformRole: PlatformRole;
  storeRoles: Record<string, StoreRole>;
}

export interface CartItem {
  productId: string;
  variantId?: string;
  optionKey?: string;
  selectedOptions?: Record<string, string | string[]>;
  title: string;
  sku: string;
  price: number;
  image?: string;
  quantity: number;
}

export interface ToastItem {
  id: string;
  kind: 'success' | 'error' | 'info';
  message: string;
}

interface AppState {
  view: AppView;
  darkMode: boolean;
  user: SessionUser | null;
  stores: Store[];
  activeStoreId: string | null;
  currencies: CurrencyRate[];
  cartByStore: Record<string, CartItem[]>;
  wishlistIds: string[];
  toasts: ToastItem[];
  setView: (view: AppView) => void;
  toggleDarkMode: () => void;
  setSession: (token: string, user: SessionUser, stores: Store[], currencies?: CurrencyRate[]) => void;
  clearSession: () => void;
  setStores: (stores: Store[]) => void;
  setActiveStoreId: (storeId: string) => void;
  setCurrencies: (currencies: CurrencyRate[]) => void;
  addToCart: (storeSlug: string, item: Omit<CartItem, 'quantity'>, qty?: number) => void;
  updateCartQty: (storeSlug: string, productId: string, variantId: string | undefined, qty: number, optionKey?: string) => void;
  removeFromCart: (storeSlug: string, productId: string, variantId?: string, optionKey?: string) => void;
  clearCart: (storeSlug: string) => void;
  toggleWishlist: (productId: string) => void;
  pushToast: (kind: ToastItem['kind'], message: string) => void;
  dismissToast: (id: string) => void;
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function buildOptionKey(selectedOptions?: Record<string, string | string[]>): string {
  if (!selectedOptions) return '';
  return Object.keys(selectedOptions)
    .sort()
    .map((k) => {
      const v = selectedOptions[k];
      return `${k}=${Array.isArray(v) ? [...v].sort().join(',') : v}`;
    })
    .join('|');
}

const VIEW_SESSION_KEY = 'storevize_view_v1';
const ACTIVE_STORE_SESSION_KEY = 'storevize_active_store_v1';

function readSessionJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeSessionJson(key: string, value: unknown): void {
  try {
    if (value === null || value === undefined) {
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // ignore storage errors
  }
}

export const useAppStore = create<AppState>((set) => ({
  view: readSessionJson<AppView>(VIEW_SESSION_KEY, { name: 'landing' }),
  darkMode: false,
  user: null,
  stores: [],
  activeStoreId: readSessionJson<string | null>(ACTIVE_STORE_SESSION_KEY, null),
  currencies: DEFAULT_CURRENCIES.map((c) => ({ ...c })),
  cartByStore: readLocalJson<Record<string, CartItem[]>>(STORAGE_KEYS.CART, {}),
  wishlistIds: readLocalJson<string[]>(STORAGE_KEYS.WISHLIST, []),
  toasts: [],

  setView: (view) => {
    writeSessionJson(VIEW_SESSION_KEY, view);
    set({ view });
  },

  toggleDarkMode: () =>
    set((state) => {
      const next = !state.darkMode;
      document.documentElement.classList.toggle('dark', next);
      return { darkMode: next };
    }),

  setSession: (token, user, stores, currencies) => {
    setAuthToken(token);
    set((state) => {
      const nextStoreId =
        state.activeStoreId && stores.some((s) => s.id === state.activeStoreId)
          ? state.activeStoreId
          : stores[0]?.id ?? null;
      writeSessionJson(ACTIVE_STORE_SESSION_KEY, nextStoreId);
      return {
        user,
        stores,
        activeStoreId: nextStoreId,
        currencies: currencies && currencies.length ? currencies : state.currencies,
      };
    });
  },

  clearSession: () => {
    setAuthToken(null);
    writeSessionJson(ACTIVE_STORE_SESSION_KEY, null);
    writeSessionJson(VIEW_SESSION_KEY, { name: 'landing' });
    set({ user: null, stores: [], activeStoreId: null, view: { name: 'landing' } });
  },

  setStores: (stores) =>
    set((state) => {
      const nextStoreId =
        state.activeStoreId && stores.some((s) => s.id === state.activeStoreId)
          ? state.activeStoreId
          : stores[0]?.id ?? null;
      writeSessionJson(ACTIVE_STORE_SESSION_KEY, nextStoreId);
      return {
        stores,
        activeStoreId: nextStoreId,
      };
    }),

  setActiveStoreId: (storeId) => {
    writeSessionJson(ACTIVE_STORE_SESSION_KEY, storeId);
    set({ activeStoreId: storeId });
  },

  setCurrencies: (currencies) => set({ currencies }),

  addToCart: (storeSlug, item, qty = 1) =>
    set((state) => {
      const current = state.cartByStore[storeSlug] ?? [];
      const optKey = item.optionKey ?? buildOptionKey(item.selectedOptions);
      const existingIdx = current.findIndex(
        (x) => x.productId === item.productId && x.variantId === item.variantId && (x.optionKey || '') === optKey,
      );
      const nextList = [...current];
      if (existingIdx >= 0) {
        nextList[existingIdx] = { ...nextList[existingIdx], quantity: nextList[existingIdx].quantity + qty };
      } else {
        nextList.push({ ...item, optionKey: optKey, quantity: qty });
      }
      const nextMap = { ...state.cartByStore, [storeSlug]: nextList };
      try {
        window.localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(nextMap));
      } catch {
        // ignore quota errors
      }
      return { cartByStore: nextMap };
    }),

  updateCartQty: (storeSlug, productId, variantId, qty, optionKey = '') =>
    set((state) => {
      const current = state.cartByStore[storeSlug] ?? [];
      const matches = (x: CartItem) =>
        x.productId === productId && x.variantId === variantId && (x.optionKey || '') === (optionKey || '');
      const nextList =
        qty <= 0
          ? current.filter((x) => !matches(x))
          : current.map((x) => (matches(x) ? { ...x, quantity: qty } : x));
      const nextMap = { ...state.cartByStore, [storeSlug]: nextList };
      try {
        window.localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(nextMap));
      } catch {
        // ignore
      }
      return { cartByStore: nextMap };
    }),

  removeFromCart: (storeSlug, productId, variantId, optionKey = '') =>
    set((state) => {
      const current = state.cartByStore[storeSlug] ?? [];
      const matches = (x: CartItem) =>
        x.productId === productId && x.variantId === variantId && (x.optionKey || '') === (optionKey || '');
      const nextMap = {
        ...state.cartByStore,
        [storeSlug]: current.filter((x) => !matches(x)),
      };
      try {
        window.localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(nextMap));
      } catch {
        // ignore
      }
      return { cartByStore: nextMap };
    }),

  clearCart: (storeSlug) =>
    set((state) => {
      const nextMap = { ...state.cartByStore, [storeSlug]: [] };
      try {
        window.localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(nextMap));
      } catch {
        // ignore
      }
      return { cartByStore: nextMap };
    }),

  toggleWishlist: (productId) =>
    set((state) => {
      const exists = state.wishlistIds.includes(productId);
      const next = exists ? state.wishlistIds.filter((id) => id !== productId) : [...state.wishlistIds, productId];
      try {
        window.localStorage.setItem(STORAGE_KEYS.WISHLIST, JSON.stringify(next));
      } catch {
        // ignore
      }
      return { wishlistIds: next };
    }),

  pushToast: (kind, message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((state) => ({ toasts: [...state.toasts.slice(-(UI_DEFAULTS.MAX_VISIBLE_TOASTS - 1)), { id, kind, message }] }));
    window.setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, UI_DEFAULTS.TOAST_DURATION_MS);
  },

  dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));

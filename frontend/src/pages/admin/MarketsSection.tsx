import { Globe2, RefreshCw, Save, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { useAppStore } from '../../store/useAppStore';
import { computeRelativeExchangeRate } from '../../../../shared/commerce-engine';
import { WORLD_COUNTRIES, WORLD_CURRENCIES, WORLD_LOCALES } from '../../../../shared/markets-catalog';
import type { CurrencyRate, SocialLoginProviderConfig, SocialLoginProviderId, Store } from '../../../../shared/types';

const SOCIAL_PROVIDERS: Array<{ id: SocialLoginProviderId; label: string; envHint: string }> = [
  { id: 'google', label: 'Google', envHint: 'GOOGLE_OAUTH_CLIENT_ID / SECRET' },
  { id: 'facebook', label: 'Facebook', envHint: 'FACEBOOK_APP_ID / SECRET' },
  { id: 'instagram', label: 'Instagram', envHint: 'INSTAGRAM_APP_ID / SECRET' },
  { id: 'x', label: 'X (Twitter)', envHint: 'X_OAUTH_CLIENT_ID / SECRET' },
  { id: 'apple', label: 'Apple', envHint: 'APPLE_CLIENT_ID / SECRET' },
];

export function MarketsSection({
  store,
  onStoreUpdated,
}: {
  store: Store;
  onStoreUpdated: (store: Store) => void;
}) {
  const { currencies, setCurrencies, pushToast } = useAppStore();
  const [saving, setSaving] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');

  const [defaultCountry, setDefaultCountry] = useState(store.country || 'IN');
  const [defaultCurrency, setDefaultCurrency] = useState(store.defaultCurrency || 'INR');
  const [defaultLocale, setDefaultLocale] = useState(store.defaultLocale || 'en-IN');
  const [supportedCountries, setSupportedCountries] = useState<string[]>(
    store.supportedCountries && store.supportedCountries.length > 0
      ? store.supportedCountries
      : ['IN', 'US', 'GB', 'AE', 'SG', 'CA', 'AU', 'DE', 'FR'],
  );
  const [supportedLocales, setSupportedLocales] = useState<string[]>(
    store.supportedLocales && store.supportedLocales.length > 0 ? store.supportedLocales : ['en-IN', 'en-US'],
  );
  const [supportedCurrencies, setSupportedCurrencies] = useState<string[]>(
    store.supportedCurrencies && store.supportedCurrencies.length > 0 ? store.supportedCurrencies : ['INR', 'USD'],
  );
  const [showRegionSelector, setShowRegionSelector] = useState<boolean>(store.showRegionSelector !== false);
  const [socialLogins, setSocialLogins] = useState<Partial<Record<SocialLoginProviderId, SocialLoginProviderConfig>>>(
    store.socialLogins ?? {},
  );
  const [rateDrafts, setRateDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    setDefaultCountry(store.country || 'IN');
    setDefaultCurrency(store.defaultCurrency || 'INR');
    setDefaultLocale(store.defaultLocale || 'en-IN');
    setSupportedCountries(
      store.supportedCountries && store.supportedCountries.length > 0
        ? store.supportedCountries
        : ['IN', 'US', 'GB', 'AE', 'SG', 'CA', 'AU', 'DE', 'FR'],
    );
    setSupportedLocales(store.supportedLocales?.length ? store.supportedLocales : ['en-IN', 'en-US']);
    setSupportedCurrencies(store.supportedCurrencies?.length ? store.supportedCurrencies : ['INR', 'USD']);
    setShowRegionSelector(store.showRegionSelector !== false);
    setSocialLogins(store.socialLogins ?? {});
  }, [store]);

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const wc of WORLD_CURRENCIES) {
      const existing = currencies.find((c) => c.code === wc.code);
      next[wc.code] = String(existing?.rateFromBase ?? wc.defaultRateFromUsd);
    }
    setRateDrafts(next);
  }, [currencies]);

  const toggleItem = (list: string[], setList: (v: string[]) => void, code: string, mustKeep?: string) => {
    if (list.includes(code)) {
      if (list.length <= 1 || code === mustKeep) return;
      setList(list.filter((x) => x !== code));
    } else {
      setList([...list, code]);
    }
  };

  const applyIndiaOnlyPreset = () => {
    setDefaultCountry('IN');
    setDefaultLocale('en-IN');
    setDefaultCurrency('INR');
    setSupportedCountries(['IN']);
    setSupportedLocales(['en-IN']);
    setSupportedCurrencies(['INR']);
    setShowRegionSelector(false);
  };

  const applyGlobalPreset = () => {
    setSupportedCountries(['IN', 'US', 'GB', 'AE', 'SG', 'CA', 'AU', 'DE', 'FR', 'HK', 'JP']);
    setSupportedLocales(['en-IN', 'en-US', 'en-GB', 'hi-IN', 'es-ES', 'fr-FR', 'de-DE', 'ar-AE']);
    setSupportedCurrencies(['INR', 'USD', 'EUR', 'GBP', 'AED', 'CAD', 'AUD', 'SGD', 'HKD']);
    setShowRegionSelector(true);
  };

  const isSingleMarketOnly =
    supportedCountries.length === 1 && supportedLocales.length === 1 && supportedCurrencies.length === 1;

  const handleSave = async () => {
    setSaving(true);
    try {
      const ensuredCountries = supportedCountries.includes(defaultCountry) ? supportedCountries : [defaultCountry, ...supportedCountries];
      const ensuredLocales = supportedLocales.includes(defaultLocale) ? supportedLocales : [defaultLocale, ...supportedLocales];
      const ensuredCurrencies = supportedCurrencies.includes(defaultCurrency) ? supportedCurrencies : [defaultCurrency, ...supportedCurrencies];

      const storeRes = await apiRequest<{ store: Store }>(`/auth/stores/${store.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          country: defaultCountry,
          defaultLocale,
          defaultCurrency,
          supportedCountries: ensuredCountries,
          supportedLocales: ensuredLocales,
          supportedCurrencies: ensuredCurrencies,
          showRegionSelector,
          socialLogins,
        }),
      });

      const ratePayload = ensuredCurrencies
        .map((code) => {
          const meta = WORLD_CURRENCIES.find((w) => w.code === code);
          const parsed = Number(rateDrafts[code]);
          return {
            code,
            rateFromBase: Number.isFinite(parsed) && parsed > 0 ? parsed : meta?.defaultRateFromUsd ?? 1,
            symbol: meta?.symbol || code,
            name: meta?.name || code,
          };
        });

      const currRes = await apiRequest<{ currencies: CurrencyRate[] }>('/auth/currencies', {
        method: 'PATCH',
        body: JSON.stringify({ rates: ratePayload }),
      });

      setCurrencies(currRes.currencies);
      onStoreUpdated(storeRes.store);
      pushToast('success', 'Markets, localization & exchange rates saved.');
    } catch (err) {
      pushToast('error', (err as Error).message || 'Failed to save market settings.');
    } finally {
      setSaving(false);
    }
  };

  const filteredCountries = WORLD_COUNTRIES.filter(
    (c) =>
      !countrySearch.trim() ||
      c.name.toLowerCase().includes(countrySearch.toLowerCase()) ||
      c.code.toLowerCase().includes(countrySearch.toLowerCase()),
  );

  const previewCurrencies: CurrencyRate[] = WORLD_CURRENCIES.map((wc) => ({
    code: wc.code,
    symbol: wc.symbol,
    name: wc.name,
    rateFromBase: Number(rateDrafts[wc.code]) || wc.defaultRateFromUsd,
    updatedAt: '',
    source: 'manual',
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
            <Globe2 className="w-5 h-5 text-indigo-600" />
            Markets, Localization &amp; Exchange Rates
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Configure supported countries, languages, currencies, base pricing/tax currency, and storefront region selector visibility.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={applyIndiaOnlyPreset}
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            India Only (INR / EN)
          </button>
          <button
            type="button"
            onClick={applyGlobalPreset}
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Global Multi-Market
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving…' : 'Save Market Settings'}
          </button>
        </div>
      </div>

      {/* Storefront Region Selector Visibility & Base Defaults */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Base Currency &amp; Default Market</h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            All catalog product prices and tax rules are anchored to your Base Currency. Shopper-selected currencies convert dynamically from this base.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">Default Country</span>
              <select
                value={defaultCountry}
                onChange={(e) => {
                  const v = e.target.value;
                  setDefaultCountry(v);
                  if (!supportedCountries.includes(v)) setSupportedCountries([...supportedCountries, v]);
                }}
                className="mt-1 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
              >
                {WORLD_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.flag} {c.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">Default Language</span>
              <select
                value={defaultLocale}
                onChange={(e) => {
                  const v = e.target.value;
                  setDefaultLocale(v);
                  if (!supportedLocales.includes(v)) setSupportedLocales([...supportedLocales, v]);
                }}
                className="mt-1 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
              >
                {WORLD_LOCALES.map((l) => (
                  <option key={l.code} value={l.code}>{l.nativeLabel} ({l.code})</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">Base Currency (Products &amp; Tax)</span>
              <select
                value={defaultCurrency}
                onChange={(e) => {
                  const v = e.target.value;
                  setDefaultCurrency(v);
                  if (!supportedCurrencies.includes(v)) setSupportedCurrencies([...supportedCurrencies, v]);
                }}
                className="mt-1 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm"
              >
                {WORLD_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.code} ({c.symbol}) — {c.name}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Storefront Unified Region Selector</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Show or hide the header Flag / Language / Currency popover on your storefront. Turn off for single-country stores (e.g. India + English + ₹ INR only).
              </p>
            </div>
            <label className="inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={showRegionSelector}
                onChange={(e) => setShowRegionSelector(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-zinc-200 dark:bg-zinc-700 rounded-full peer peer-checked:bg-indigo-600 relative after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
            </label>
          </div>
          {isSingleMarketOnly && showRegionSelector && (
            <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              Only 1 country, 1 language, and 1 currency are enabled. You can toggle off the unified selector above to keep your storefront header minimal.
            </div>
          )}
        </div>
      </div>

      {/* Supported Countries */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Supported Ship-To Countries ({supportedCountries.length})
          </h3>
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={countrySearch}
              onChange={(e) => setCountrySearch(e.target.value)}
              placeholder="Filter countries…"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 max-h-56 overflow-y-auto pr-1">
          {filteredCountries.map((c) => {
            const active = supportedCountries.includes(c.code);
            return (
              <button
                key={c.code}
                type="button"
                onClick={() => toggleItem(supportedCountries, setSupportedCountries, c.code, defaultCountry)}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left text-xs transition ${
                  active
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-100 font-medium'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                <span>{c.flag}</span>
                <span className="truncate">{c.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Supported Locales & Currencies + Exchange Rates */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Supported Languages / Locales ({supportedLocales.length})
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {WORLD_LOCALES.map((l) => {
              const active = supportedLocales.includes(l.code);
              return (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => toggleItem(supportedLocales, setSupportedLocales, l.code, defaultLocale)}
                  className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition ${
                    active
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-100 font-medium'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  <span>{l.nativeLabel}</span>
                  <span className="text-[10px] opacity-70">{l.code}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Supported Currencies &amp; Exchange Rates ({supportedCurrencies.length})
            </h3>
            <button
              type="button"
              onClick={() => {
                const reset: Record<string, string> = {};
                for (const wc of WORLD_CURRENCIES) reset[wc.code] = String(wc.defaultRateFromUsd);
                setRateDrafts(reset);
              }}
              className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:underline"
            >
              <RefreshCw className="w-3 h-3" /> Reset defaults
            </button>
          </div>
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {WORLD_CURRENCIES.map((wc) => {
              const active = supportedCurrencies.includes(wc.code);
              const isBase = wc.code === defaultCurrency;
              const rel = computeRelativeExchangeRate(defaultCurrency, wc.code, previewCurrencies);
              return (
                <div
                  key={wc.code}
                  className={`flex items-center justify-between gap-3 px-3 py-2 rounded-lg border text-xs ${
                    active ? 'border-indigo-300 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/20' : 'border-zinc-200 dark:border-zinc-800 opacity-70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleItem(supportedCurrencies, setSupportedCurrencies, wc.code, defaultCurrency)}
                    className="flex items-center gap-2 text-left min-w-0 flex-1"
                  >
                    <input type="checkbox" checked={active} readOnly className="rounded" />
                    <span className="font-semibold">{wc.code}</span>
                    <span className="text-zinc-500 truncate">{wc.name} ({wc.symbol})</span>
                    {isBase && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                        BASE
                      </span>
                    )}
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-zinc-400">1 {defaultCurrency} = {rel} {wc.code}</span>
                    <input
                      type="number"
                      step="0.0001"
                      min="0.0001"
                      value={rateDrafts[wc.code] ?? String(wc.defaultRateFromUsd)}
                      onChange={(e) => setRateDrafts({ ...rateDrafts, [wc.code]: e.target.value })}
                      title="Rate per 1 USD"
                      className="w-20 px-2 py-1 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-right text-xs"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Customer Social Logins */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Customer Social Logins (Storefront Authentication)
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Enable or disable social OAuth providers for customers registering or signing in on this store. Leave Client ID / Secret blank to use platform-wide environment variables.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {SOCIAL_PROVIDERS.map((p) => {
            const cfg = socialLogins[p.id] ?? { enabled: false, clientId: '', clientSecret: '' };
            return (
              <div key={p.id} className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{p.label}</span>
                  <label className="inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(cfg.enabled)}
                      onChange={(e) =>
                        setSocialLogins({
                          ...socialLogins,
                          [p.id]: { ...cfg, enabled: e.target.checked },
                        })
                      }
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-zinc-200 dark:bg-zinc-700 rounded-full peer peer-checked:bg-indigo-600 relative after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4" />
                  </label>
                </div>
                {cfg.enabled && (
                  <div className="space-y-2 pt-1">
                    <input
                      type="text"
                      value={cfg.clientId || ''}
                      onChange={(e) =>
                        setSocialLogins({
                          ...socialLogins,
                          [p.id]: { ...cfg, clientId: e.target.value },
                        })
                      }
                      placeholder={`Client ID (or ${p.envHint})`}
                      className="w-full px-2.5 py-1.5 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs"
                    />
                    <input
                      type="password"
                      value={cfg.clientSecret || ''}
                      onChange={(e) =>
                        setSocialLogins({
                          ...socialLogins,
                          [p.id]: { ...cfg, clientSecret: e.target.value },
                        })
                      }
                      placeholder="Client Secret (optional if set in env)"
                      className="w-full px-2.5 py-1.5 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

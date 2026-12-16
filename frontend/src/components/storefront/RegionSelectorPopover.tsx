import { ChevronDown, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getCountryAndMajorCurrencies,
  getCountryAndMajorLocales,
  getCountryMeta,
  WORLD_COUNTRIES,
  WORLD_LOCALES,
} from '../../../../shared/markets-catalog';
import { UI_LIBRARY_MAP, type UiLibraryId } from '../../../../shared/ui-libraries';
import type { Store } from '../../../../shared/types';

export interface RegionSelectorThemeProps {
  surfaceBg: string;
  pageBg: string;
  borderClass: string;
  textPrimary: string;
  textMuted: string;
  isDark: boolean;
  primaryColor: string;
  primaryFg: string;
  btnRadius: string;
  uiLibrary: UiLibraryId;
  headerTextColor?: string;
}

export function RegionSelectorPopover({
  store,
  country,
  locale,
  currency,
  themeStyle,
  onSave,
}: {
  store: Store;
  country: string;
  locale: string;
  currency: string;
  themeStyle: RegionSelectorThemeProps;
  onSave: (next: { country: string; locale: string; currency: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<'country' | 'locale' | 'currency' | null>(null);
  const [search, setSearch] = useState('');

  const [draftCountry, setDraftCountry] = useState(country);
  const [draftLocale, setDraftLocale] = useState(locale);
  const [draftCurrency, setDraftCurrency] = useState(currency);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraftCountry(country);
    setDraftLocale(locale);
    setDraftCurrency(currency);
  }, [country, locale, currency]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const allowedCountries = useMemo(() => {
    const codes = store.supportedCountries && store.supportedCountries.length > 0 ? store.supportedCountries : WORLD_COUNTRIES.map((c) => c.code);
    const set = new Set(codes.map((c) => c.toUpperCase()));
    return WORLD_COUNTRIES.filter((c) => set.has(c.code)).sort((a, b) => a.name.localeCompare(b.name));
  }, [store.supportedCountries]);

  const localeOptions = useMemo(
    () => getCountryAndMajorLocales(draftCountry, store.supportedLocales ?? []),
    [draftCountry, store.supportedLocales],
  );

  const currencyOptions = useMemo(
    () => getCountryAndMajorCurrencies(draftCountry, store.supportedCurrencies ?? []),
    [draftCountry, store.supportedCurrencies],
  );

  if (store.showRegionSelector === false) {
    return null;
  }

  const activeCountryMeta = getCountryMeta(country);
  const activeLocaleMeta = WORLD_LOCALES.find((l) => l.code === locale) ?? {
    code: locale,
    nativeLabel: locale,
    shortCode: locale.slice(0, 2).toUpperCase(),
  };

  const draftCountryMeta = getCountryMeta(draftCountry);
  const draftLocaleMeta =
    localeOptions.find((l) => l.code === draftLocale) ?? localeOptions[0] ?? { code: draftLocale, nativeLabel: draftLocale, shortCode: 'EN' };
  const draftCurrencyMeta =
    currencyOptions.find((c) => c.code === draftCurrency) ?? currencyOptions[0] ?? { code: draftCurrency, name: draftCurrency, symbol: draftCurrency };

  const filteredCountries = allowedCountries.filter(
    (c) => !search.trim() || c.name.toLowerCase().includes(search.toLowerCase()) || c.code.toLowerCase().includes(search.toLowerCase()),
  );

  const groupedCountries = filteredCountries.reduce<Record<string, typeof filteredCountries>>((acc, c) => {
    const letter = c.name[0]?.toUpperCase() || '#';
    if (!acc[letter]) acc[letter] = [];
    acc[letter].push(c);
    return acc;
  }, {});

  const filteredLocales = localeOptions.filter(
    (l) => !search.trim() || l.nativeLabel.toLowerCase().includes(search.toLowerCase()) || l.label.toLowerCase().includes(search.toLowerCase()),
  );

  const filteredCurrencies = currencyOptions.filter(
    (c) => !search.trim() || c.code.toLowerCase().includes(search.toLowerCase()) || c.name.toLowerCase().includes(search.toLowerCase()),
  );

  const handleSelectCountry = (nextCode: string) => {
    setDraftCountry(nextCode);
    const meta = getCountryMeta(nextCode);
    const nextLocales = getCountryAndMajorLocales(nextCode, store.supportedLocales ?? []);
    const nextCurrencies = getCountryAndMajorCurrencies(nextCode, store.supportedCurrencies ?? []);
    if (nextLocales.some((l) => l.code === meta.locales[0])) setDraftLocale(meta.locales[0]);
    else if (nextLocales[0]) setDraftLocale(nextLocales[0].code);
    if (nextCurrencies.some((c) => c.code === meta.currency)) setDraftCurrency(meta.currency);
    else if (nextCurrencies[0]) setDraftCurrency(nextCurrencies[0].code);
    setOpenDropdown(null);
    setSearch('');
  };

  const uiMeta = UI_LIBRARY_MAP[themeStyle.uiLibrary] ?? UI_LIBRARY_MAP.native;
  const hoverItemClass = themeStyle.isDark ? 'hover:bg-white/10' : 'hover:bg-black/5';
  const activeItemClass = themeStyle.isDark ? 'bg-white/15 font-semibold' : 'bg-black/5 font-semibold';
  const dropdownSurfaceClass = `${themeStyle.surfaceBg} ${themeStyle.textPrimary} border ${themeStyle.borderClass}`;

  return (
    <div ref={containerRef} className="relative" data-ui-lib={themeStyle.uiLibrary}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setOpenDropdown(null);
          setSearch('');
        }}
        style={themeStyle.headerTextColor ? { color: themeStyle.headerTextColor } : undefined}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 border ${themeStyle.borderClass} text-xs font-medium hover:opacity-80 transition ${
          themeStyle.headerTextColor ? '' : themeStyle.textPrimary
        } ${themeStyle.btnRadius}`}
        aria-label="Select shipping country, language, and currency"
      >
        <span className="text-base leading-none">{activeCountryMeta.flag}</span>
        <span className="flex flex-col items-start leading-tight text-[10px]">
          <span className="opacity-75">{activeLocaleMeta.shortCode}/</span>
          <span className="font-bold">{currency}</span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 opacity-60" />
      </button>

      {open && (
        <div
          style={{
            borderRadius: uiMeta.previewRadius,
            boxShadow: uiMeta.previewShadow,
          }}
          className={`absolute right-0 mt-2 w-80 ${dropdownSurfaceClass} shadow-2xl p-5 z-50 space-y-4`}
        >
          {/* Ship to */}
          <div className="space-y-1.5 relative">
            <div className="text-sm font-bold">Ship to</div>
            <button
              type="button"
              onClick={() => {
                setOpenDropdown(openDropdown === 'country' ? null : 'country');
                setSearch('');
              }}
              style={{ borderRadius: uiMeta.previewRadius }}
              className={`w-full flex items-center justify-between px-3 py-2.5 border ${themeStyle.borderClass} ${themeStyle.pageBg} text-sm`}
            >
              <span className="flex items-center gap-2 truncate">
                <span className="text-base">{draftCountryMeta.flag}</span>
                <span className="truncate">{draftCountryMeta.name}</span>
              </span>
              <ChevronDown className="w-4 h-4 opacity-60 shrink-0" />
            </button>

            {openDropdown === 'country' && (
              <div
                style={{ borderRadius: uiMeta.previewRadius, boxShadow: uiMeta.previewShadow }}
                className={`absolute left-0 right-0 top-full mt-1 ${dropdownSurfaceClass} shadow-xl z-50 p-2`}
              >
                <div className="relative mb-2">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search country…"
                    autoFocus
                    style={{ borderRadius: uiMeta.previewRadius }}
                    className={`w-full pl-9 pr-3 py-2 border ${themeStyle.borderClass} ${themeStyle.pageBg} ${themeStyle.textPrimary} text-sm outline-none`}
                  />
                </div>
                <div className="max-h-52 overflow-y-auto space-y-1">
                  {Object.keys(groupedCountries)
                    .sort()
                    .map((letter) => (
                      <div key={letter}>
                        <div className={`px-2 py-1 text-xs font-bold ${themeStyle.textMuted} border-b ${themeStyle.borderClass}`}>{letter}</div>
                        {groupedCountries[letter].map((c) => (
                          <button
                            key={c.code}
                            type="button"
                            onClick={() => handleSelectCountry(c.code)}
                            style={{ borderRadius: uiMeta.previewRadius }}
                            className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-sm text-left ${hoverItemClass} ${
                              draftCountry === c.code ? activeItemClass : ''
                            }`}
                          >
                            <span>{c.flag}</span>
                            <span>{c.name}</span>
                          </button>
                        ))}
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>

          {/* Language */}
          <div className="space-y-1.5 relative">
            <div className="text-sm font-bold">Language</div>
            <button
              type="button"
              onClick={() => {
                setOpenDropdown(openDropdown === 'locale' ? null : 'locale');
                setSearch('');
              }}
              style={{ borderRadius: uiMeta.previewRadius }}
              className={`w-full flex items-center justify-between px-3 py-2.5 border ${themeStyle.borderClass} ${themeStyle.pageBg} text-sm`}
            >
              <span className="truncate">{draftLocaleMeta.nativeLabel}</span>
              <ChevronDown className="w-4 h-4 opacity-60 shrink-0" />
            </button>

            {openDropdown === 'locale' && (
              <div
                style={{ borderRadius: uiMeta.previewRadius, boxShadow: uiMeta.previewShadow }}
                className={`absolute left-0 right-0 top-full mt-1 ${dropdownSurfaceClass} shadow-xl z-50 p-2`}
              >
                <div className="relative mb-2">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search language…"
                    autoFocus
                    style={{ borderRadius: uiMeta.previewRadius }}
                    className={`w-full pl-9 pr-3 py-2 border ${themeStyle.borderClass} ${themeStyle.pageBg} ${themeStyle.textPrimary} text-sm outline-none`}
                  />
                </div>
                <div className="max-h-48 overflow-y-auto space-y-0.5">
                  {filteredLocales.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => {
                        setDraftLocale(l.code);
                        setOpenDropdown(null);
                        setSearch('');
                      }}
                      style={{ borderRadius: uiMeta.previewRadius }}
                      className={`w-full flex items-center justify-between px-2.5 py-2 text-sm text-left ${hoverItemClass} ${
                        draftLocale === l.code ? activeItemClass : ''
                      }`}
                    >
                      <span>{l.nativeLabel}</span>
                      <span className={`text-xs ${themeStyle.textMuted}`}>{l.code}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Currency */}
          <div className="space-y-1.5 relative">
            <div className="text-sm font-bold">Currency</div>
            <button
              type="button"
              onClick={() => {
                setOpenDropdown(openDropdown === 'currency' ? null : 'currency');
                setSearch('');
              }}
              style={{ borderRadius: uiMeta.previewRadius }}
              className={`w-full flex items-center justify-between px-3 py-2.5 border ${themeStyle.borderClass} ${themeStyle.pageBg} text-sm`}
            >
              <span className="truncate">
                {draftCurrencyMeta.code} ( {draftCurrencyMeta.name} )
              </span>
              <ChevronDown className="w-4 h-4 opacity-60 shrink-0" />
            </button>

            {openDropdown === 'currency' && (
              <div
                style={{ borderRadius: uiMeta.previewRadius, boxShadow: uiMeta.previewShadow }}
                className={`absolute left-0 right-0 top-full mt-1 ${dropdownSurfaceClass} shadow-xl z-50 p-2`}
              >
                <div className="relative mb-2">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search currency…"
                    autoFocus
                    style={{ borderRadius: uiMeta.previewRadius }}
                    className={`w-full pl-9 pr-3 py-2 border ${themeStyle.borderClass} ${themeStyle.pageBg} ${themeStyle.textPrimary} text-sm outline-none`}
                  />
                </div>
                <div className="max-h-48 overflow-y-auto space-y-0.5">
                  {filteredCurrencies.map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => {
                        setDraftCurrency(c.code);
                        setOpenDropdown(null);
                        setSearch('');
                      }}
                      style={{ borderRadius: uiMeta.previewRadius }}
                      className={`w-full flex items-center justify-between px-2.5 py-2 text-sm text-left ${hoverItemClass} ${
                        draftCurrency === c.code ? activeItemClass : ''
                      }`}
                    >
                      <span>
                        {c.code} ( {c.name} )
                      </span>
                      <span className={`text-xs ${themeStyle.textMuted}`}>{c.symbol}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              onSave({ country: draftCountry, locale: draftLocale, currency: draftCurrency });
              setOpen(false);
              setOpenDropdown(null);
            }}
            style={{
              backgroundColor: themeStyle.primaryColor,
              color: themeStyle.primaryFg,
              borderRadius: themeStyle.btnRadius.includes('full') ? '9999px' : uiMeta.previewRadius,
            }}
            className="w-full py-2.5 text-sm font-semibold hover:opacity-90 transition"
          >
            Save
          </button>
        </div>
      )}
    </div>
  );
}

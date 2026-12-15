import { ArrowRight, Check, Palette, Store as StoreIcon } from 'lucide-react';
import React, { useState } from 'react';
import { apiRequest } from '../lib/api';
import { ALL_THEMES_ALPHABETICAL } from '../../../shared/theme-catalog';
import { UI_LIBRARIES } from '../../../shared/ui-libraries';
import type { Store, ThemeId, UiLibraryId } from '../../../shared/types';
import { useAppStore } from '../store/useAppStore';

export function OnboardingWizard() {
  const { stores, setStores, setActiveStoreId, setView, pushToast } = useAppStore();
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [tagline, setTagline] = useState('');
  const [country, setCountry] = useState('US');
  const [currency, setCurrency] = useState('USD');
  const [locale, setLocale] = useState('en-US');
  const [themeId, setThemeId] = useState<ThemeId>('minimal-luxury');
  const [uiLibrary, setUiLibrary] = useState<UiLibraryId>('native');
  const [themeSearch, setThemeSearch] = useState('');
  const [productTitle, setProductTitle] = useState('');
  const [productSku, setProductSku] = useState('SKU-001');
  const [productPrice, setProductPrice] = useState('145');
  const [submitting, setSubmitting] = useState(false);

  const handleFinish = async () => {
    setSubmitting(true);
    try {
      const cleanSlug = (slug || name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `store-${Date.now()}`;
      const res = await apiRequest<{ store: Store }>('/auth/stores', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim() || 'My New Store',
          slug: cleanSlug,
          tagline: tagline.trim(),
          country,
          defaultCurrency: currency,
          defaultLocale: locale,
          activeThemeId: themeId,
          uiLibrary,
        }),
      });
      if (productTitle.trim()) {
        await apiRequest(`/stores/${res.store.id}/catalog/products`, {
          method: 'POST',
          body: JSON.stringify({
            title: productTitle.trim(),
            sku: productSku.trim() || 'SKU-001',
            price: Number(productPrice) || 95,
            stock: 25,
            status: 'active',
            featured: true,
            description: `Initial flagship item for ${res.store.name}.`,
          }),
        });
      }
      setStores([...stores, res.store]);
      setActiveStoreId(res.store.id);
      pushToast('success', `Store "${res.store.name}" provisioned with ${themeId} theme.`);
      setView({ name: 'admin', section: 'overview' });
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to create store.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] dark:bg-slate-950 py-12 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2 text-sm font-bold text-[#1C2532] dark:text-white">
            <StoreIcon className="w-4 h-4 text-[#1875F0]" />
            <span>StoreVize Store Setup Wizard</span>
          </div>
          <button
            type="button"
            onClick={() => setView({ name: 'admin', section: 'overview' })}
            className="text-xs font-semibold text-[#5C6B7A] hover:text-[#1875F0]"
          >
            Skip to Control Panel
          </button>
        </div>

        {/* Step Progress */}
        <div className="grid grid-cols-4 gap-2 mb-6">
          {['01. Brand', '02. Region', '03. Theme', '04. First Item'].map((label, idx) => {
            const num = idx + 1;
            const active = num === step;
            const done = num < step;
            return (
              <div
                key={label}
                className={`px-3 py-2 rounded-md border text-xs font-semibold ${
                  active
                    ? 'bg-[#1875F0] text-white border-[#1875F0]'
                    : done
                      ? 'bg-white dark:bg-slate-900 border-[#008A4B]/50 text-[#008A4B] dark:text-emerald-400'
                      : 'bg-white dark:bg-slate-900 border-[#DCE3EC] dark:border-slate-800 text-[#5C6B7A]'
                }`}
              >
                {label}
              </div>
            );
          })}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-lg p-6 sm:p-8 shadow-sm">
          {step === 1 && (
            <div className="space-y-4">
              <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-white">Define your storefront identity</h1>
              <div>
                <label htmlFor="wiz-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Store Name</label>
                <input
                  id="wiz-name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
                  }}
                  placeholder="Nordic Form Studio"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="wiz-slug" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Storefront URL Slug</label>
                <input
                  id="wiz-slug"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                  placeholder="nordic-form"
                  className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="wiz-tag" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Tagline</label>
                <input
                  id="wiz-tag"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="Functional lighting and studio furnishings"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-white">Currency, locale & regional defaults</h1>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="wiz-country" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Country</label>
                  <select
                    id="wiz-country"
                    value={country}
                    onChange={(e) => {
                      const next = e.target.value;
                      setCountry(next);
                      if (next === 'IN') {
                        setCurrency('INR');
                        setLocale('en-IN');
                      }
                    }}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    <option value="IN">India (IN)</option>
                    <option value="US">United States (US)</option>
                    <option value="GB">United Kingdom (GB)</option>
                    <option value="DE">Germany (DE)</option>
                    <option value="FR">France (FR)</option>
                    <option value="JP">Japan (JP)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="wiz-curr" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Base Currency</label>
                  <select id="wiz-curr" value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg">
                    <option value="INR">INR (₹) — Indian Rupee</option>
                    <option value="USD">USD ($) — US Dollar</option>
                    <option value="EUR">EUR (€) — Euro</option>
                    <option value="GBP">GBP (£) — British Pound</option>
                    <option value="JPY">JPY (¥) — Japanese Yen</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="wiz-loc" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Default Locale</label>
                  <select id="wiz-loc" value={locale} onChange={(e) => setLocale(e.target.value)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg">
                    <option value="en-IN">English (India)</option>
                    <option value="hi-IN">हिन्दी (India)</option>
                    <option value="en-US">English (US)</option>
                    <option value="fr-FR">Français (FR)</option>
                    <option value="de-DE">Deutsch (DE)</option>
                    <option value="es-ES">Español (ES)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Palette className="w-5 h-5 text-[#1875F0]" />
                Choose from {ALL_THEMES_ALPHABETICAL.length} Instant Site themes
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">Sorted alphabetically (A–Z). You can switch themes and UI component libraries anytime later without affecting products or orders.</p>
              <input
                type="search"
                aria-label="Filter themes"
                value={themeSearch}
                onChange={(e) => setThemeSearch(e.target.value)}
                placeholder={`Filter ${ALL_THEMES_ALPHABETICAL.length} themes by industry, color, or layout...`}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[260px] overflow-y-auto pr-1">
                {ALL_THEMES_ALPHABETICAL.filter((t) => {
                  const q = themeSearch.trim().toLowerCase();
                  return !q || `${t.name} ${t.industryGroup} ${t.category} ${t.tagline} ${t.heroLayout}`.toLowerCase().includes(q);
                }).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setThemeId(t.id)}
                    className={`p-3.5 text-left rounded-lg border transition-colors ${
                      themeId === t.id
                        ? 'border-[#1875F0] bg-[#F4F8FF] dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">{t.name}</span>
                      <div className="flex items-center gap-1">
                        {t.previewSwatches.slice(0, 3).map((hex, i) => (
                          <span key={i} className="w-2.5 h-2.5 rounded-full border border-black/15" style={{ backgroundColor: hex }} />
                        ))}
                        {themeId === t.id && <Check className="w-4 h-4 text-[#1875F0] ml-1" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-[#1875F0] font-medium mt-0.5">{t.industryGroup} · {t.heroLayout}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{t.tagline}</p>
                  </button>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <label htmlFor="wiz-uilib" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Storefront UI Component Library ({UI_LIBRARIES.length} Design Systems)
                </label>
                <select
                  id="wiz-uilib"
                  value={uiLibrary}
                  onChange={(e) => setUiLibrary(e.target.value as UiLibraryId)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  {UI_LIBRARIES.map((lib) => (
                    <option key={lib.id} value={lib.id}>
                      {lib.name} ({lib.version}) — {lib.badge}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-white">Add your first product (optional)</h1>
              <div>
                <label htmlFor="wiz-prod" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Product Title</label>
                <input
                  id="wiz-prod"
                  value={productTitle}
                  onChange={(e) => setProductTitle(e.target.value)}
                  placeholder="Cast Brass Desk Sconce"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="wiz-sku" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">SKU</label>
                  <input id="wiz-sku" value={productSku} onChange={(e) => setProductSku(e.target.value)} className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
                </div>
                <div>
                  <label htmlFor="wiz-price" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Price ({currency})</label>
                  <input id="wiz-price" type="number" value={productPrice} onChange={(e) => setProductPrice(e.target.value)} className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
                </div>
              </div>
            </div>
          )}

          <div className="mt-8 pt-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 disabled:opacity-40"
            >
              Previous
            </button>
            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep((s) => s + 1)}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white bg-[#1875F0] hover:bg-[#1261C9] rounded-md transition-colors"
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white bg-[#1875F0] hover:bg-[#1261C9] rounded-md transition-colors disabled:opacity-60"
              >
                {submitting ? 'Provisioning Store...' : 'Launch Storefront'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

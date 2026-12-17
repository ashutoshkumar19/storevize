import { BookOpen, CheckCircle2, Info, Ruler, ShieldCheck, Sparkles, Wrench } from 'lucide-react';
import React, { useState } from 'react';
import type { CmsPage, Product, StoreIndustryConfig } from '../../../../shared/types';

export function IndustryPdpModules({
  product,
  industryConfig,
  compatFilter,
  cmsPages,
  onNavigateCms,
  borderClass,
  surfaceBg,
  textMuted,
  accentColor,
  btnRadius,
  customizationNote,
  onChangeCustomizationNote,
}: {
  product: Product;
  industryConfig?: StoreIndustryConfig;
  compatFilter?: { make: string; model: string; year: string };
  cmsPages: CmsPage[];
  onNavigateCms: (slug: string) => void;
  borderClass: string;
  surfaceBg: string;
  textMuted: string;
  accentColor: string;
  btnRadius: string;
  customizationNote: string;
  onChangeCustomizationNote: (val: string) => void;
}) {
  const [sizeOpen, setSizeOpen] = useState(false);
  const [activePdpTabId, setActivePdpTabId] = useState<string | null>(null);

  const pdpTabPages = cmsPages.filter((p) => p.placements?.includes('pdp_tab'));
  const pdpCalloutPages = cmsPages.filter((p) => p.placements?.includes('pdp_callout'));

  const compatRows = product.compatibility ?? [];
  const hasVehicleSelected = Boolean(compatFilter?.make || compatFilter?.model || compatFilter?.year);
  const isFitMatch =
    hasVehicleSelected &&
    (product.attributes?.make?.toLowerCase() === 'universal' ||
      compatRows.some((c) => {
        const mk = !compatFilter?.make || c.make.toLowerCase() === compatFilter.make.toLowerCase() || c.make.toLowerCase() === 'universal';
        const md = !compatFilter?.model || c.model.toLowerCase().includes(compatFilter.model.toLowerCase());
        const yr = !compatFilter?.year
          ? true
          : (c.yearFrom === undefined || Number(compatFilter.year) >= c.yearFrom) &&
            (c.yearTo === undefined || Number(compatFilter.year) <= c.yearTo);
        return mk && md && yr;
      }));

  return (
    <div className="space-y-4">
      {/* Fitment / Vehicle Compatibility Badge & Matrix */}
      {(industryConfig?.storefrontProfile.enableCompatibilityFinder || compatRows.length > 0) && (
        <div className={`p-3.5 border ${borderClass} ${surfaceBg} ${btnRadius} space-y-2`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5" style={{ color: accentColor }} />
              Vehicle / Device Fitment
            </span>
            {hasVehicleSelected && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded ${
                  isFitMatch ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}
              >
                <CheckCircle2 className="w-3 h-3" />
                {isFitMatch
                  ? `Fits ${[compatFilter?.year, compatFilter?.make, compatFilter?.model].filter(Boolean).join(' ')}`
                  : 'Verify fitment below'}
              </span>
            )}
          </div>
          {compatRows.length > 0 ? (
            <div className="text-[11px] space-y-1 max-h-28 overflow-y-auto">
              {compatRows.map((c, idx) => (
                <div key={idx} className="flex justify-between gap-2 py-0.5 border-t border-current/5">
                  <span className="font-medium">
                    {c.make} {c.model} {c.trim || ''}
                  </span>
                  <span className={`font-mono-tabular ${textMuted}`}>
                    {c.yearFrom || 'All'}–{c.yearTo || 'Present'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className={`text-[11px] ${textMuted}`}>
              {product.attributes?.make ? `Compatible with ${product.attributes.make} ${product.attributes.model || ''}` : 'Universal / Check specifications below.'}
            </p>
          )}
        </div>
      )}

      {/* Apparel Size Guide */}
      {industryConfig?.storefrontProfile.enableSizeGuide && (
        <div className={`border ${borderClass} ${surfaceBg} ${btnRadius} p-3`}>
          <button
            type="button"
            onClick={() => setSizeOpen((v) => !v)}
            className="w-full flex items-center justify-between text-xs font-semibold"
          >
            <span className="flex items-center gap-1.5">
              <Ruler className="w-3.5 h-3.5" style={{ color: accentColor }} />
              Size &amp; Fit Guide
            </span>
            <span className={textMuted}>{sizeOpen ? 'Hide' : 'View chart'}</span>
          </button>
          {sizeOpen && (
            <table className="w-full text-[11px] mt-3 border-t border-current/10">
              <thead>
                <tr className={`text-left ${textMuted}`}>
                  <th className="py-1.5">Size</th>
                  <th className="py-1.5">Chest (in)</th>
                  <th className="py-1.5">Waist (in)</th>
                  <th className="py-1.5">Fit Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-current/5 font-mono-tabular">
                <tr><td className="py-1">S</td><td>36–38</td><td>29–31</td><td className="font-sans">True to size</td></tr>
                <tr><td className="py-1">M</td><td>39–41</td><td>32–34</td><td className="font-sans">True to size</td></tr>
                <tr><td className="py-1">L</td><td>42–44</td><td>35–37</td><td className="font-sans">Relaxed drape</td></tr>
                <tr><td className="py-1">XL</td><td>45–47</td><td>38–40</td><td className="font-sans">Relaxed drape</td></tr>
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Furniture Dimensions & Assembly */}
      {industryConfig?.storefrontProfile.enableDimensionVisualizer && (product.dimensionsCm || product.attributes?.dimensions || product.attributes?.assembly_required) && (
        <div className={`p-3.5 border ${borderClass} ${surfaceBg} ${btnRadius} text-xs space-y-1.5`}>
          <div className="font-semibold flex items-center gap-1.5">
            <Ruler className="w-3.5 h-3.5" style={{ color: accentColor }} />
            Dimensions &amp; Delivery Specs
          </div>
          {(product.attributes?.dimensions || product.dimensionsCm) && (
            <p className="font-mono-tabular">Dimensions: {product.attributes?.dimensions || product.dimensionsCm}</p>
          )}
          {product.attributes?.assembly_required && (
            <p className={textMuted}>Assembly: {product.attributes.assembly_required}</p>
          )}
        </div>
      )}

      {/* Book Bibliographic & Excerpt Highlight */}
      {industryConfig?.storefrontProfile.enableBookExcerpt && (product.attributes?.author || product.attributes?.isbn) && (
        <div className={`p-3.5 border ${borderClass} ${surfaceBg} ${btnRadius} text-xs space-y-1`}>
          <div className="font-semibold flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" style={{ color: accentColor }} />
            Edition &amp; Bibliographic Record
          </div>
          {product.attributes?.author && <p>Author: <span className="font-semibold">{product.attributes.author}</span></p>}
          <div className={`flex flex-wrap gap-3 font-mono-tabular text-[11px] ${textMuted}`}>
            {product.attributes?.isbn && <span>ISBN: {product.attributes.isbn}</span>}
            {product.attributes?.publisher && <span>Publisher: {product.attributes.publisher}</span>}
            {product.attributes?.language && <span>Language: {product.attributes.language}</span>}
          </div>
        </div>
      )}

      {/* Artisan / Bespoke Customization Note */}
      {industryConfig?.storefrontProfile.enableCustomizationNotes && (
        <div className={`p-3.5 border ${borderClass} ${surfaceBg} ${btnRadius} space-y-2`}>
          <label className="text-xs font-semibold flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" style={{ color: accentColor }} />
            Customization / Engraving / Bespoke Instructions
          </label>
          <input
            value={customizationNote}
            onChange={(e) => onChangeCustomizationNote(e.target.value)}
            placeholder={product.attributes?.customization_options || 'Optional monogram, finish note, or sizing request...'}
            className={`w-full px-3 py-1.5 text-xs bg-transparent border ${borderClass} ${btnRadius}`}
          />
        </div>
      )}

      {/* Custom Pages Placed on PDP Callout */}
      {pdpCalloutPages.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {pdpCalloutPages.map((pg) => (
            <button
              key={pg.id}
              type="button"
              onClick={() => onNavigateCms(pg.slug)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border ${borderClass} ${surfaceBg} ${btnRadius} hover:underline`}
            >
              <ShieldCheck className="w-3.5 h-3.5" style={{ color: accentColor }} />
              {pg.title}
            </button>
          ))}
        </div>
      )}

      {/* Custom Pages Placed as PDP Tabs */}
      {pdpTabPages.length > 0 && (
        <div className={`border ${borderClass} ${surfaceBg} ${btnRadius} p-3 space-y-2`}>
          <div className="flex flex-wrap gap-2 border-b border-current/10 pb-2">
            {pdpTabPages.map((pg) => {
              const active = (activePdpTabId ?? pdpTabPages[0].id) === pg.id;
              return (
                <button
                  key={pg.id}
                  type="button"
                  onClick={() => setActivePdpTabId(pg.id)}
                  className={`text-xs px-2 py-1 rounded ${active ? 'font-semibold underline underline-offset-4' : textMuted}`}
                >
                  {pg.title}
                </button>
              );
            })}
          </div>
          {(() => {
            const tabPage = pdpTabPages.find((p) => p.id === (activePdpTabId ?? pdpTabPages[0].id));
            if (!tabPage) return null;
            return (
              <div className={`text-xs leading-relaxed ${textMuted} whitespace-pre-line`}>
                {tabPage.content || 'See full policy page for details.'}
              </div>
            );
          })()}
        </div>
      )}

      {/* Storefront Guarantee Strip */}
      {industryConfig && (
        <div className={`flex items-center gap-2 text-[11px] ${textMuted}`}>
          <Info className="w-3.5 h-3.5 shrink-0" />
          <span>Configured for {industryConfig.industryName} · Live inventory &amp; warranty tracking enabled</span>
        </div>
      )}
    </div>
  );
}

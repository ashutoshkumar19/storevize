import { Car, Filter, RotateCcw } from 'lucide-react';
import React from 'react';
import type { StoreIndustryConfig } from '../../../../shared/types';

interface DynamicFacetFilterBarProps {
  industryConfig?: StoreIndustryConfig;
  facetCounts: Record<string, Record<string, number>>;
  selectedFacets: Record<string, string[]>;
  onToggleFacet: (attributeKey: string, value: string) => void;
  onClearAll: () => void;
  compatFilter: { make: string; model: string; year: string };
  onChangeCompatFilter: (next: { make: string; model: string; year: string }) => void;
  compatOptions: { makes: string[]; models: string[] };
  borderClass: string;
  accentColor: string;
  mutedClass: string;
}

export function CompatibilityFinderBar({
  industryConfig,
  compatFilter,
  onChangeCompatFilter,
  compatOptions,
  borderClass,
  accentColor,
  btnRadius,
}: {
  industryConfig?: StoreIndustryConfig;
  compatFilter: { make: string; model: string; year: string };
  onChangeCompatFilter: (next: { make: string; model: string; year: string }) => void;
  compatOptions: { makes: string[]; models: string[] };
  borderClass: string;
  accentColor: string;
  btnRadius: string;
}) {
  if (!industryConfig?.storefrontProfile.enableCompatibilityFinder) return null;

  return (
    <div className={`p-4 border ${borderClass} rounded-lg mb-5 bg-black/[0.02] dark:bg-white/[0.02]`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
          <Car className="w-4 h-4" style={{ color: accentColor }} />
          <span>{industryConfig.storefrontProfile.finderTitle || 'Compatibility Finder'}</span>
        </div>
        {(compatFilter.make || compatFilter.model || compatFilter.year) && (
          <button
            type="button"
            onClick={() => onChangeCompatFilter({ make: '', model: '', year: '' })}
            className="text-xs underline opacity-75 hover:opacity-100"
          >
            Clear Vehicle / Device
          </button>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <input
          type="number"
          placeholder="Year (e.g., 2022)"
          value={compatFilter.year}
          onChange={(e) => onChangeCompatFilter({ ...compatFilter, year: e.target.value })}
          className={`px-3 py-2 text-xs bg-transparent border ${borderClass} ${btnRadius}`}
        />
        {compatOptions.makes.length > 0 ? (
          <select
            value={compatFilter.make}
            onChange={(e) => onChangeCompatFilter({ ...compatFilter, make: e.target.value })}
            className={`px-3 py-2 text-xs bg-transparent border ${borderClass} ${btnRadius}`}
          >
            <option value="">All Makes / Brands</option>
            {compatOptions.makes.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        ) : (
          <input
            placeholder="Make / Brand (e.g., Honda)"
            value={compatFilter.make}
            onChange={(e) => onChangeCompatFilter({ ...compatFilter, make: e.target.value })}
            className={`px-3 py-2 text-xs bg-transparent border ${borderClass} ${btnRadius}`}
          />
        )}
        {compatOptions.models.length > 0 ? (
          <select
            value={compatFilter.model}
            onChange={(e) => onChangeCompatFilter({ ...compatFilter, model: e.target.value })}
            className={`px-3 py-2 text-xs bg-transparent border ${borderClass} ${btnRadius}`}
          >
            <option value="">All Models</option>
            {compatOptions.models.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        ) : (
          <input
            placeholder="Model (e.g., Civic)"
            value={compatFilter.model}
            onChange={(e) => onChangeCompatFilter({ ...compatFilter, model: e.target.value })}
            className={`px-3 py-2 text-xs bg-transparent border ${borderClass} ${btnRadius}`}
          />
        )}
      </div>
    </div>
  );
}

export function DynamicFacetSidebar({
  industryConfig,
  facetCounts,
  selectedFacets,
  onToggleFacet,
  onClearAll,
  borderClass,
  accentColor,
  mutedClass,
}: Omit<DynamicFacetFilterBarProps, 'compatFilter' | 'onChangeCompatFilter' | 'compatOptions'>) {
  const facets = (industryConfig?.searchFacets ?? [])
    .filter((f) => f.enabled && f.type !== 'compatibility')
    .sort((a, b) => a.sortOrder - b.sortOrder);

  if (facets.length === 0) return null;
  const activeCount = Object.values(selectedFacets).reduce((s, a) => s + a.length, 0);

  return (
    <div className={`space-y-4 pt-4 border-t ${borderClass}`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5">
          <Filter className="w-3.5 h-3.5" style={{ color: accentColor }} />
          {industryConfig?.industryName} Filters
        </span>
        {activeCount > 0 && (
          <button type="button" onClick={onClearAll} className={`text-[11px] inline-flex items-center gap-1 ${mutedClass} hover:underline`}>
            <RotateCcw className="w-3 h-3" />
            Reset ({activeCount})
          </button>
        )}
      </div>

      {facets.map((facet) => {
        const counts = facetCounts[facet.attributeKey] ?? {};
        const def = industryConfig?.attributeDefinitions.find((a) => a.key === facet.attributeKey);
        const options = Array.from(new Set([...(def?.options ?? []), ...Object.keys(counts)]));
        if (options.length === 0 && facet.type !== 'boolean') return null;

        const chosen = selectedFacets[facet.attributeKey] ?? [];

        return (
          <div key={facet.key} className="space-y-1.5">
            <div className="text-xs font-semibold">{facet.label}</div>
            {facet.type === 'boolean' ? (
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={chosen.includes('true')}
                  onChange={() => onToggleFacet(facet.attributeKey, 'true')}
                />
                <span>Yes</span>
              </label>
            ) : (
              <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                {options.map((opt) => {
                  const checked = chosen.includes(opt);
                  const cnt = counts[opt];
                  return (
                    <label key={opt} className="flex items-center justify-between gap-2 text-xs cursor-pointer py-0.5">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => onToggleFacet(facet.attributeKey, opt)}
                        />
                        <span>{opt}</span>
                      </span>
                      {cnt !== undefined && <span className={`text-[11px] font-mono-tabular ${mutedClass}`}>{cnt}</span>}
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

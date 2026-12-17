import { Plus, Trash2 } from 'lucide-react';
import React from 'react';
import type { ProductCompatibilityRecord, StoreIndustryConfig } from '../../../../../shared/types';

export type CompatibilityDraft = Omit<ProductCompatibilityRecord, 'id' | 'storeId' | 'tenantId' | 'productId'>;

interface DynamicAttributeFormProps {
  industryConfig: StoreIndustryConfig | null;
  attributes: Record<string, string>;
  onChangeAttributes: (next: Record<string, string>) => void;
  compatibility: CompatibilityDraft[];
  onChangeCompatibility: (next: CompatibilityDraft[]) => void;
}

export function DynamicAttributeForm({
  industryConfig,
  attributes,
  onChangeAttributes,
  compatibility,
  onChangeCompatibility,
}: DynamicAttributeFormProps) {
  if (!industryConfig) return null;

  const enabledGroups = industryConfig.attributeGroups
    .filter((g) => g.enabled)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const enabledFields = industryConfig.attributeDefinitions
    .filter((f) => f.enabled)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const setAttr = (key: string, val: string) => {
    onChangeAttributes({ ...attributes, [key]: val });
  };

  const hasCompatibilityField =
    enabledFields.some((f) => f.type === 'compatibility') || industryConfig.storefrontProfile.enableCompatibilityFinder;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="text-xs font-bold text-[#1C2532] dark:text-white">
            {industryConfig.industryName} Attributes
          </h4>
          <p className="text-[11px] text-[#5C6B7A]">
            Schema-driven fields configured for this store. Optional unless marked required.
          </p>
        </div>
      </div>

      {enabledGroups.map((grp) => {
        const grpFields = enabledFields.filter((f) => f.groupId === grp.id && f.type !== 'compatibility');
        if (grpFields.length === 0) return null;
        return (
          <div key={grp.id} className="p-3.5 rounded-lg border border-[#DCE3EC] dark:border-slate-800 space-y-3">
            <h5 className="text-xs font-semibold text-slate-800 dark:text-slate-200">{grp.label}</h5>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {grpFields.map((field) => {
                const value = attributes[field.key] ?? '';
                const isReq = Boolean(field.validation?.required);
                return (
                  <div key={field.key} className={field.type === 'rich_text' ? 'sm:col-span-2' : ''}>
                    <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {field.label}
                      {field.unit ? ` (${field.unit})` : ''}
                      {isReq && <span className="text-rose-500 ml-0.5">*</span>}
                    </label>
                    {field.type === 'select' && field.options ? (
                      <select
                        value={value}
                        onChange={(e) => setAttr(field.key, e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md"
                      >
                        <option value="">Select {field.label}...</option>
                        {field.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : field.type === 'multiselect' && field.options ? (
                      <div className="flex flex-wrap gap-1.5 p-2 rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950">
                        {field.options.map((opt) => {
                          const selected = value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean);
                          const active = selected.includes(opt);
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => {
                                const next = active ? selected.filter((s) => s !== opt) : [...selected, opt];
                                setAttr(field.key, next.join(', '));
                              }}
                              className={`px-2 py-0.5 text-[11px] rounded border transition-colors ${
                                active
                                  ? 'bg-[#1875F0] text-white border-[#1875F0]'
                                  : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    ) : field.type === 'boolean' ? (
                      <select
                        value={value}
                        onChange={(e) => setAttr(field.key, e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md"
                      >
                        <option value="">Not specified</option>
                        <option value="true">Yes</option>
                        <option value="false">No</option>
                      </select>
                    ) : field.type === 'rich_text' ? (
                      <textarea
                        rows={2}
                        value={value}
                        onChange={(e) => setAttr(field.key, e.target.value)}
                        placeholder={field.placeholder || `Enter ${field.label}`}
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md"
                      />
                    ) : (
                      <input
                        type={field.type === 'number' || field.type === 'range' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                        value={value}
                        min={field.validation?.min}
                        max={field.validation?.max}
                        onChange={(e) => setAttr(field.key, e.target.value)}
                        placeholder={field.placeholder || (field.type === 'dimensions' ? 'e.g., 120 × 60 × 75 cm' : `Enter ${field.label}`)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {hasCompatibilityField && (
        <div className="p-3.5 rounded-lg border border-[#DCE3EC] dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <div>
              <h5 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Fitment & Compatibility Matrix</h5>
              <p className="text-[11px] text-slate-500">Define compatible vehicles or devices (Make, Model, Year range).</p>
            </div>
            <button
              type="button"
              onClick={() =>
                onChangeCompatibility([
                  ...compatibility,
                  { dimensionType: 'vehicle', make: '', model: '', yearFrom: 2018, yearTo: 2026, trim: '' },
                ])
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#1875F0] text-white rounded"
            >
              <Plus className="w-3 h-3" />
              Add Fitment Row
            </button>
          </div>
          {compatibility.map((row, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <input
                value={row.make}
                onChange={(e) =>
                  onChangeCompatibility(compatibility.map((c, i) => (i === idx ? { ...c, make: e.target.value } : c)))
                }
                placeholder="Make (e.g. Honda)"
                className="col-span-3 px-2 py-1 text-xs border border-[#CBD5E1] dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <input
                value={row.model}
                onChange={(e) =>
                  onChangeCompatibility(compatibility.map((c, i) => (i === idx ? { ...c, model: e.target.value } : c)))
                }
                placeholder="Model (e.g. Civic)"
                className="col-span-3 px-2 py-1 text-xs border border-[#CBD5E1] dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <input
                type="number"
                value={row.yearFrom ?? ''}
                onChange={(e) =>
                  onChangeCompatibility(
                    compatibility.map((c, i) => (i === idx ? { ...c, yearFrom: e.target.value ? Number(e.target.value) : undefined } : c)),
                  )
                }
                placeholder="From Yr"
                className="col-span-2 px-2 py-1 text-xs border border-[#CBD5E1] dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <input
                type="number"
                value={row.yearTo ?? ''}
                onChange={(e) =>
                  onChangeCompatibility(
                    compatibility.map((c, i) => (i === idx ? { ...c, yearTo: e.target.value ? Number(e.target.value) : undefined } : c)),
                  )
                }
                placeholder="To Yr"
                className="col-span-2 px-2 py-1 text-xs border border-[#CBD5E1] dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <input
                value={row.trim ?? ''}
                onChange={(e) =>
                  onChangeCompatibility(compatibility.map((c, i) => (i === idx ? { ...c, trim: e.target.value } : c)))
                }
                placeholder="Trim"
                className="col-span-1 px-2 py-1 text-xs border border-[#CBD5E1] dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                onClick={() => onChangeCompatibility(compatibility.filter((_, i) => i !== idx))}
                className="col-span-1 text-slate-400 hover:text-rose-600 flex justify-center"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

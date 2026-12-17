import { Check, Layers, Plus, RotateCcw, Save, Sliders, Sparkles, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Modal, SectionHeader } from '../../components/ui/Primitives';
import { apiRequest } from '../../lib/api';
import type {
  AttributeFieldDef,
  AttributeFieldType,
  AttributeGroupDef,
  IndustryBlueprint,
  PosModuleId,
  SearchFacetDef,
  Store,
  StoreIndustryConfig,
} from '../../../../shared/types';
import { useAppStore } from '../../store/useAppStore';

const FIELD_TYPES: AttributeFieldType[] = [
  'text',
  'number',
  'select',
  'multiselect',
  'boolean',
  'date',
  'dimensions',
  'range',
  'compatibility',
  'rich_text',
];

const ALL_POS_MODULES: { id: PosModuleId; label: string; desc: string }[] = [
  { id: 'variant_matrix', label: 'Size/Variant Matrix Grid', desc: 'Rapid grid picker for multi-option products' },
  { id: 'vehicle_fitment', label: 'Vehicle Fitment Lookup', desc: 'Year/Make/Model/VIN bar with fitment indicators' },
  { id: 'service_bay', label: 'Service / Work-Order Bay', desc: 'Intake, parts + labor tracking & pickup billing' },
  { id: 'serial_imei_capture', label: 'Serial / IMEI / VIN Prompt', desc: 'Capture unit serials at checkout for warranty' },
  { id: 'isbn_lookup', label: 'ISBN / Author Quick Lookup', desc: 'Bibliographic search & special-order intake' },
  { id: 'deposit_layaway', label: 'Split Deposit / Layaway', desc: 'Collect booking deposits and balance on delivery' },
  { id: 'delivery_scheduling', label: 'Delivery & Assembly Scheduling', desc: 'Assign delivery slot and freight instructions' },
  { id: 'custom_commission', label: 'Bespoke / Customization Notes', desc: 'Capture engraving, dimensions, or maker specs' },
  { id: 'fast_exchange', label: 'In-Store Exchange & Return', desc: 'Swap variants or refund directly on register' },
  { id: 'hold_cart', label: 'Hold / Park Active Cart', desc: 'Suspend and resume multi-customer baskets' },
  { id: 'customer_loyalty', label: 'Customer CRM & Loyalty', desc: 'Attach shopper profile and award points' },
  { id: 'gift_receipt', label: 'Gift Receipt Mode', desc: 'Print price-hidden gift receipts' },
];

export function IndustryConfigSection({
  store,
  onStoreUpdated,
}: {
  store: Store;
  onStoreUpdated: (s: Store) => void;
}) {
  const { pushToast } = useAppStore();
  const [config, setConfig] = useState<StoreIndustryConfig | null>(null);
  const [blueprints, setBlueprints] = useState<IndustryBlueprint[]>([]);
  const [tab, setTab] = useState<'overview' | 'attributes' | 'facets' | 'inventory_pos'>('overview');
  const [saving, setSaving] = useState(false);
  const [newBlueprintOpen, setNewBlueprintOpen] = useState(false);
  const [bpName, setBpName] = useState('');
  const [bpBase, setBpBase] = useState('general-retail');

  // New attribute state
  const [newAttrLabel, setNewAttrLabel] = useState('');
  const [newAttrKey, setNewAttrKey] = useState('');
  const [newAttrType, setNewAttrType] = useState<AttributeFieldType>('text');
  const [newAttrGroup, setNewAttrGroup] = useState('');
  const [newAttrOptions, setNewAttrOptions] = useState('');
  const [newGroupName, setNewGroupName] = useState('');

  const load = async () => {
    const [cfgRes, bpRes] = await Promise.all([
      apiRequest<{ config: StoreIndustryConfig }>(`/stores/${store.id}/configuration`),
      apiRequest<{ allBlueprints: IndustryBlueprint[] }>('/industries/catalog'),
    ]);
    setConfig(cfgRes.config);
    setBlueprints(bpRes.allBlueprints || []);
    if (cfgRes.config.attributeGroups[0]) {
      setNewAttrGroup(cfgRes.config.attributeGroups[0].id);
    }
  };

  useEffect(() => {
    load();
  }, [store.id]);

  const saveConfig = async (patch: Partial<StoreIndustryConfig> & { applyBlueprintDefaults?: boolean }) => {
    if (!config) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ config: StoreIndustryConfig }>(`/stores/${store.id}/configuration`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setConfig(res.config);
      if (patch.industryId) {
        onStoreUpdated({ ...store, industryId: res.config.industryId });
      }
      pushToast('success', 'Store industry configuration saved.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to save configuration.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      const res = await apiRequest<{ config: StoreIndustryConfig }>(`/stores/${store.id}/configuration/reset-defaults`, {
        method: 'POST',
      });
      setConfig(res.config);
      pushToast('success', 'Configuration reset to industry defaults.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCustomBlueprint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bpName.trim()) return;
    try {
      const res = await apiRequest<{ blueprint: IndustryBlueprint }>('/industries/custom', {
        method: 'POST',
        body: JSON.stringify({ name: bpName.trim(), baseBlueprintId: bpBase }),
      });
      setBlueprints((prev) => [res.blueprint, ...prev]);
      setNewBlueprintOpen(false);
      setBpName('');
      await saveConfig({ industryId: res.blueprint.id, applyBlueprintDefaults: true });
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to create custom store type.');
    }
  };

  const addGroup = () => {
    if (!config || !newGroupName.trim()) return;
    const id = newGroupName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `grp_${Date.now()}`;
    const nextGroup: AttributeGroupDef = {
      id,
      label: newGroupName.trim(),
      enabled: true,
      sortOrder: config.attributeGroups.length + 1,
    };
    const nextGroups = [...config.attributeGroups, nextGroup];
    setNewGroupName('');
    setNewAttrGroup(id);
    setConfig({ ...config, attributeGroups: nextGroups });
  };

  const addAttribute = () => {
    if (!config || !newAttrLabel.trim()) return;
    const key = (newAttrKey || newAttrLabel).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `field_${Date.now()}`;
    if (config.attributeDefinitions.some((a) => a.key === key)) {
      pushToast('error', `Attribute key "${key}" already exists.`);
      return;
    }
    const nextAttr: AttributeFieldDef = {
      key,
      label: newAttrLabel.trim(),
      groupId: newAttrGroup || config.attributeGroups[0]?.id || 'general',
      type: newAttrType,
      enabled: true,
      filterable: true,
      sortable: newAttrType === 'number' || newAttrType === 'date',
      searchable: true,
      showOnCard: false,
      showOnPdp: true,
      showInPos: false,
      sortOrder: config.attributeDefinitions.length + 1,
      ...(newAttrType === 'select' || newAttrType === 'multiselect'
        ? { options: newAttrOptions.split(',').map((s) => s.trim()).filter(Boolean) }
        : {}),
    };
    const nextDefs = [...config.attributeDefinitions, nextAttr];
    const nextFacets: SearchFacetDef[] = [
      ...config.searchFacets,
      {
        key,
        label: nextAttr.label,
        type: newAttrType === 'boolean' ? 'boolean' : newAttrType === 'range' || newAttrType === 'number' ? 'range' : 'checkbox',
        attributeKey: key,
        enabled: false,
        sortOrder: config.searchFacets.length + 1,
      },
    ];
    setConfig({ ...config, attributeDefinitions: nextDefs, searchFacets: nextFacets });
    setNewAttrLabel('');
    setNewAttrKey('');
    setNewAttrOptions('');
  };

  if (!config) return <div className="h-48 rounded-lg bg-slate-200/70 dark:bg-slate-800 animate-pulse" />;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Industry & Store Configuration"
        description={`Active store type: ${config.industryName}. Customize product attributes, filters, sorting, inventory workflows, storefront capabilities, and POS modules.`}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNewBlueprintOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              New Custom Store Type
            </button>
            <button
              type="button"
              onClick={handleReset}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Defaults
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                saveConfig({
                  attributeGroups: config.attributeGroups,
                  attributeDefinitions: config.attributeDefinitions,
                  searchFacets: config.searchFacets,
                  sortOptions: config.sortOptions,
                  inventoryProfile: config.inventoryProfile,
                  posProfile: config.posProfile,
                  storefrontProfile: config.storefrontProfile,
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#1875F0] hover:bg-[#1261C9] text-white rounded-md"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>
        }
      />

      <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit text-xs font-medium">
        {[
          { id: 'overview', label: 'Store Type & Capabilities' },
          { id: 'attributes', label: `Attributes & Groups (${config.attributeDefinitions.length})` },
          { id: 'facets', label: `Search Filters & Sorting (${config.searchFacets.length})` },
          { id: 'inventory_pos', label: 'Inventory & POS Workflows' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3 py-1.5 rounded-md ${
              tab === t.id ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#1875F0]" />
              Switch Industry Blueprint
            </h2>
            <p className="text-xs text-slate-500">
              Selecting a different industry lets you either merge new recommended attributes non-destructively or apply its full defaults.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
              {blueprints.map((bp) => {
                const active = config.industryId === bp.id;
                return (
                  <button
                    key={bp.id}
                    type="button"
                    onClick={() => saveConfig({ industryId: bp.id, applyBlueprintDefaults: false })}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      active
                        ? 'border-[#1875F0] bg-[#F4F8FF] dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">{bp.name}</span>
                      {active && <Check className="w-3.5 h-3.5 text-[#1875F0]" />}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{bp.tagline}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#1875F0]" />
              Storefront Capability Widgets
            </h2>
            <div className="space-y-2.5 text-xs">
              {[
                { key: 'enableCompatibilityFinder', label: 'Compatibility / Vehicle Finder Bar' },
                { key: 'enableSizeGuide', label: 'Apparel Size Guide & Fit Drawer' },
                { key: 'enableSpecComparison', label: 'Technical Spec Comparison Matrix' },
                { key: 'enableDimensionVisualizer', label: 'Dimensions & Assembly Guide' },
                { key: 'enableCustomizationNotes', label: 'Bespoke / Artisan Customization Input' },
                { key: 'enableBookExcerpt', label: 'Book Excerpt & Bibliographic Card' },
              ].map((item) => {
                const checked = Boolean(config.storefrontProfile[item.key as keyof typeof config.storefrontProfile]);
                return (
                  <label key={item.key} className="flex items-center justify-between p-2.5 rounded-md border border-slate-200 dark:border-slate-800 cursor-pointer">
                    <span className="font-medium text-slate-800 dark:text-slate-200">{item.label}</span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          storefrontProfile: { ...config.storefrontProfile, [item.key]: e.target.checked },
                        })
                      }
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'attributes' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <h2 className="text-sm font-semibold">Add Custom Attribute Group or Product Field</h2>
            <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <input
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="New attribute group name (e.g., Acoustic Specs)"
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md w-72"
              />
              <button type="button" onClick={addGroup} className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-md">
                + Add Group
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
              <input
                value={newAttrLabel}
                onChange={(e) => setNewAttrLabel(e.target.value)}
                placeholder="Field Label (e.g., Torque Rating)"
                className="px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              />
              <input
                value={newAttrKey}
                onChange={(e) => setNewAttrKey(e.target.value)}
                placeholder="Key (auto if blank)"
                className="px-3 py-2 text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              />
              <select
                value={newAttrType}
                onChange={(e) => setNewAttrType(e.target.value as AttributeFieldType)}
                className="px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              >
                {FIELD_TYPES.map((ft) => (
                  <option key={ft} value={ft}>
                    {ft}
                  </option>
                ))}
              </select>
              <select
                value={newAttrGroup}
                onChange={(e) => setNewAttrGroup(e.target.value)}
                className="px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              >
                {config.attributeGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={addAttribute}
                className="px-3 py-2 text-xs font-semibold bg-[#1875F0] text-white rounded-md"
              >
                + Add Attribute
              </button>
            </div>
            {(newAttrType === 'select' || newAttrType === 'multiselect') && (
              <input
                value={newAttrOptions}
                onChange={(e) => setNewAttrOptions(e.target.value)}
                placeholder="Comma-separated options (e.g., Petrol, Diesel, Electric)"
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              />
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                <tr>
                  <th className="p-3">Enabled</th>
                  <th className="p-3">Label / Key</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Filterable</th>
                  <th className="p-3">Card / POS</th>
                  <th className="p-3">Required</th>
                  <th className="p-3 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {config.attributeDefinitions.map((attr, idx) => (
                  <tr key={attr.key}>
                    <td className="p-3">
                      <input
                        type="checkbox"
                        checked={attr.enabled}
                        onChange={(e) => {
                          const next = [...config.attributeDefinitions];
                          next[idx] = { ...attr, enabled: e.target.checked };
                          setConfig({ ...config, attributeDefinitions: next });
                        }}
                      />
                    </td>
                    <td className="p-3">
                      <input
                        value={attr.label}
                        onChange={(e) => {
                          const next = [...config.attributeDefinitions];
                          next[idx] = { ...attr, label: e.target.value };
                          setConfig({ ...config, attributeDefinitions: next });
                        }}
                        className="font-medium bg-transparent border-b border-transparent focus:border-[#1875F0] outline-none"
                      />
                      <div className="text-[10px] font-mono-tabular text-slate-400">{attr.key}</div>
                    </td>
                    <td className="p-3 font-mono-tabular text-slate-600 dark:text-slate-300">{attr.type}</td>
                    <td className="p-3">
                      <input
                        type="checkbox"
                        checked={Boolean(attr.filterable)}
                        onChange={(e) => {
                          const next = [...config.attributeDefinitions];
                          next[idx] = { ...attr, filterable: e.target.checked };
                          setConfig({ ...config, attributeDefinitions: next });
                        }}
                      />
                    </td>
                    <td className="p-3 space-x-2">
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={Boolean(attr.showOnCard)}
                          onChange={(e) => {
                            const next = [...config.attributeDefinitions];
                            next[idx] = { ...attr, showOnCard: e.target.checked };
                            setConfig({ ...config, attributeDefinitions: next });
                          }}
                        />
                        Card
                      </label>
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={Boolean(attr.showInPos)}
                          onChange={(e) => {
                            const next = [...config.attributeDefinitions];
                            next[idx] = { ...attr, showInPos: e.target.checked };
                            setConfig({ ...config, attributeDefinitions: next });
                          }}
                        />
                        POS
                      </label>
                    </td>
                    <td className="p-3">
                      <input
                        type="checkbox"
                        checked={Boolean(attr.validation?.required)}
                        onChange={(e) => {
                          const next = [...config.attributeDefinitions];
                          next[idx] = { ...attr, validation: { ...attr.validation, required: e.target.checked } };
                          setConfig({ ...config, attributeDefinitions: next });
                        }}
                      />
                    </td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setConfig({
                            ...config,
                            attributeDefinitions: config.attributeDefinitions.filter((a) => a.key !== attr.key),
                          })
                        }
                        className="p-1 text-slate-400 hover:text-rose-500"
                        title="Remove attribute"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'facets' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#1875F0]" />
              Storefront Filter Facets
            </h2>
            {config.searchFacets.map((facet, idx) => (
              <div key={facet.key} className="flex items-center justify-between p-2.5 rounded-md border border-slate-200 dark:border-slate-800 text-xs">
                <div>
                  <div className="font-semibold">{facet.label}</div>
                  <div className="text-[11px] font-mono-tabular text-slate-400">
                    {facet.attributeKey} · {facet.type}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={facet.enabled}
                  onChange={(e) => {
                    const next = [...config.searchFacets];
                    next[idx] = { ...facet, enabled: e.target.checked };
                    setConfig({ ...config, searchFacets: next });
                  }}
                />
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3">
            <h2 className="text-sm font-semibold">Sorting Options</h2>
            {config.sortOptions.map((sort, idx) => (
              <div key={sort.id} className="flex items-center justify-between p-2.5 rounded-md border border-slate-200 dark:border-slate-800 text-xs">
                <div>
                  <div className="font-semibold">{sort.label}</div>
                  <div className="text-[11px] font-mono-tabular text-slate-400">
                    {sort.field} ({sort.direction})
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={sort.enabled}
                  onChange={(e) => {
                    const next = [...config.sortOptions];
                    next[idx] = { ...sort, enabled: e.target.checked };
                    setConfig({ ...config, sortOptions: next });
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'inventory_pos' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold">Inventory Tracking Workflows</h2>
            {[
              { key: 'trackVariants', label: 'Track Variant-Level Stock Matrix' },
              { key: 'trackSerialNumbers', label: 'Track Unit Serial / VIN / IMEI Numbers' },
              { key: 'trackBatchesAndExpiry', label: 'Track Batch / Lot / Edition & Expiry' },
              { key: 'allowMadeToOrder', label: 'Allow Made-to-Order / Custom Lead Times' },
              { key: 'trackAssemblyParts', label: 'Track Assembly Components & Parts' },
              { key: 'requiresFreightMetadata', label: 'Require Freight Weight & Dimensions' },
            ].map((item) => (
              <label key={item.key} className="flex items-center justify-between p-2.5 rounded-md border border-slate-200 dark:border-slate-800 cursor-pointer">
                <span className="font-medium">{item.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(config.inventoryProfile[item.key as keyof typeof config.inventoryProfile])}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      inventoryProfile: { ...config.inventoryProfile, [item.key]: e.target.checked },
                    })
                  }
                />
              </label>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3 text-xs">
            <h2 className="text-sm font-semibold">Industry POS Terminal Modules</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ALL_POS_MODULES.map((mod) => {
                const enabled = config.posProfile.enabledModules.includes(mod.id);
                return (
                  <label key={mod.id} className={`p-2.5 rounded-md border cursor-pointer ${enabled ? 'border-[#1875F0] bg-[#F4F8FF]/60 dark:bg-blue-950/20' : 'border-slate-200 dark:border-slate-800'}`}>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold">{mod.label}</span>
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(e) => {
                          const nextMods = e.target.checked
                            ? Array.from(new Set([...config.posProfile.enabledModules, mod.id]))
                            : config.posProfile.enabledModules.filter((m) => m !== mod.id);
                          setConfig({
                            ...config,
                            posProfile: { ...config.posProfile, enabledModules: nextMods },
                          });
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">{mod.desc}</p>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <Modal open={newBlueprintOpen} onClose={() => setNewBlueprintOpen(false)} title="Create Custom Store Type">
        <form onSubmit={handleCreateCustomBlueprint} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Custom Business Type Name</label>
            <input
              required
              value={bpName}
              onChange={(e) => setBpName(e.target.value)}
              placeholder="e.g., Pet Care & Veterinary Supply"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Starting Template</label>
            <select
              value={bpBase}
              onChange={(e) => setBpBase(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
            >
              {blueprints.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setNewBlueprintOpen(false)} className="px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700">
              Cancel
            </button>
            <button type="submit" className="px-4 py-1.5 text-xs font-semibold bg-[#1875F0] text-white rounded-md">
              Create & Apply
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

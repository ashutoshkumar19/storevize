import { Copy, Download, FolderTree, Layers, Package, Percent, Plus, Search, Sparkles, Tag, Trash2, Upload, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { EmptyState, Modal, SafeImage, SectionHeader, StatusText } from '../../components/ui/Primitives';
import { apiRequest, uploadStoreMedia } from '../../lib/api';
import { formatMoney } from '../../../../shared/commerce-engine';
import type { Category, Product, ProductOption, ProductOptionType, ProductType, ProductVariant, Store, StoreIndustryConfig } from '../../../../shared/types';
import { DynamicAttributeForm, type CompatibilityDraft } from '../../components/admin/catalog/DynamicAttributeForm';
import { useAppStore } from '../../store/useAppStore';

const IMAGE_LIBRARY = [
  { label: 'Travertine Lamp', url: '/src/assets/images/hero_architectural_lamp_1797113686844.jpg' },
  { label: 'Stoneware Vessel', url: '/src/assets/images/product_ceramic_vessel_1797113688658.jpg' },
  { label: 'Merino Throw', url: '/src/assets/images/product_wool_throw_1797113687801.jpg' },
  { label: 'Studio Headphones', url: '/src/assets/images/product_studio_headphones_1797113688289.jpg' },
  { label: 'Gooseneck Kettle', url: '/src/assets/images/product_espresso_kettle_1797113688363.jpg' },
  { label: 'Belgian Linen Coat', url: '/src/assets/images/product_linen_coat_1797113688925.jpg' },
];

type EditorTab = 'general' | 'variants' | 'inventory' | 'seo';

export function CatalogSection({ store }: { store: Store }) {
  const { pushToast } = useAppStore();
  const [sectionTab, setSectionTab] = useState<'products' | 'categories'>('products');
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkPercent, setBulkPercent] = useState('10');

  // Category CRUD state
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catParentId, setCatParentId] = useState<string>('');

  // Modal states
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorTab, setEditorTab] = useState<EditorTab>('general');
  const [editing, setEditing] = useState<Product | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState('title,sku,price,stock,type\nCast Brass Taper Holder,AL-BRS-090,85,20,physical\nLinen Cushion Set,AL-TXT-091,110,15,physical');
  const [aiBusy, setAiBusy] = useState(false);

  // Tab 1: General & Media
  const [title, setTitle] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [price, setPrice] = useState('120');
  const [compareAtPrice, setCompareAtPrice] = useState('');
  const [costPrice, setCostPrice] = useState('45');
  const [type, setType] = useState<ProductType>('physical');
  const [status, setStatus] = useState<Product['status']>('active');
  const [categoryId, setCategoryId] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [customImageUrl, setCustomImageUrl] = useState('');
  const [videos, setVideos] = useState<string[]>([]);
  const [videoUrl, setVideoUrl] = useState('');
  const [featured, setFeatured] = useState(false);
  const [taxable, setTaxable] = useState(true);

  // Tab 2: Variants & Product Options
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [varAxis1Name, setVarAxis1Name] = useState('Size');
  const [varAxis1Values, setVarAxis1Values] = useState('Small, Medium, Large');
  const [varAxis2Name, setVarAxis2Name] = useState('Finish');
  const [varAxis2Values, setVarAxis2Values] = useState('');
  const [productOptions, setProductOptions] = useState<ProductOption[]>([]);

  // Tab 3: Inventory, Shipping, Digital, Subscriptions & Volume Pricing
  const [stock, setStock] = useState('20');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [weightKg, setWeightKg] = useState('1.0');
  const [dimensionsCm, setDimensionsCm] = useState('');
  const [downloadUrl, setDownloadUrl] = useState('');
  const [subscriptionInterval, setSubscriptionInterval] = useState<'weekly' | 'monthly' | 'quarterly' | 'annual' | ''>('');
  const [subscriptionDiscountPercent, setSubscriptionDiscountPercent] = useState('10');
  const [volumeTiers, setVolumeTiers] = useState<{ minQty: number; discountPercent: number }[]>([]);
  const [bundleItems, setBundleItems] = useState<{ productId: string; title?: string; quantity: number }[]>([]);

  // Tab 4: Specs, Custom Fields & SEO
  const [industryConfig, setIndustryConfig] = useState<StoreIndustryConfig | null>(null);
  const [schemaAttributes, setSchemaAttributes] = useState<Record<string, string>>({});
  const [compatibilityRows, setCompatibilityRows] = useState<CompatibilityDraft[]>([]);
  const [attributesList, setAttributesList] = useState<{ key: string; value: string }[]>([]);
  const [customFieldsList, setCustomFieldsList] = useState<{ key: string; value: string }[]>([]);
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');

  useEffect(() => {
    apiRequest<{ config: StoreIndustryConfig }>(`/stores/${store.id}/configuration`)
      .then((res) => setIndustryConfig(res.config))
      .catch(() => setIndustryConfig(null));
  }, [store.id]);

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ search, status: statusFilter, type: typeFilter, categoryId: categoryFilter }).toString();
      const res = await apiRequest<{ products: Product[]; categories: Category[] }>(`/stores/${store.id}/catalog/products?${qs}`);
      setProducts(res.products);
      setCategories(res.categories);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [store.id, search, statusFilter, typeFilter, categoryFilter]);

  const openCreate = () => {
    setEditing(null);
    setEditorTab('general');
    setTitle('');
    setSku(`ECB-${Math.floor(1000 + Math.random() * 8999)}`);
    setBarcode('');
    setPrice('120');
    setCompareAtPrice('');
    setCostPrice('48');
    setType('physical');
    setStatus('active');
    setCategoryId(categories[0]?.id || '');
    setTagsText('');
    setDescription('');
    setImages([IMAGE_LIBRARY[1].url]);
    setCustomImageUrl('');
    setVideoUrl('');
    setFeatured(true);
    setTaxable(true);
    setVariants([]);
    setProductOptions([]);
    setStock('20');
    setLowStockThreshold('5');
    setWeightKg('1.0');
    setDimensionsCm('');
    setDownloadUrl('');
    setSubscriptionInterval('');
    setSubscriptionDiscountPercent('10');
    setVolumeTiers([]);
    setBundleItems([]);
    setSchemaAttributes({});
    setCompatibilityRows([]);
    setAttributesList([]);
    setCustomFieldsList([]);
    setSeoTitle('');
    setSeoDescription('');
    setEditorOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setEditorTab('general');
    setTitle(p.title);
    setSku(p.sku);
    setBarcode(p.barcode);
    setPrice(String(p.price));
    setCompareAtPrice(p.compareAtPrice !== undefined ? String(p.compareAtPrice) : '');
    setCostPrice(String(p.costPrice));
    setType(p.type);
    setStatus(p.status);
    setCategoryId(p.categoryId);
    setTagsText(p.tags.join(', '));
    setDescription(p.description);
    setImages(p.images.length > 0 ? [...p.images] : []);
    setCustomImageUrl('');
    setVideos(p.videos && p.videos.length > 0 ? [...p.videos] : p.videoUrl ? [p.videoUrl] : []);
    setVideoUrl('');
    setFeatured(p.featured);
    setTaxable(p.taxable);
    setVariants(structuredClone(p.variants || []));
    setProductOptions(structuredClone(p.productOptions || []));
    setStock(String(p.stock));
    setLowStockThreshold(String(p.lowStockThreshold));
    setWeightKg(String(p.weightKg));
    setDimensionsCm(p.dimensionsCm || '');
    setDownloadUrl(p.downloadUrl || '');
    setSubscriptionInterval(p.subscriptionInterval || '');
    setSubscriptionDiscountPercent(String(p.subscriptionDiscountPercent ?? 10));
    setVolumeTiers(structuredClone(p.volumeTiers || []));
    setBundleItems(structuredClone(p.bundleItems || []));
    const schemaKeys = new Set((industryConfig?.attributeDefinitions ?? []).map((a) => a.key));
    const schemaAttrs: Record<string, string> = {};
    const extraAttrs: { key: string; value: string }[] = [];
    for (const [k, v] of Object.entries(p.attributes || {})) {
      if (schemaKeys.has(k)) schemaAttrs[k] = v;
      else extraAttrs.push({ key: k, value: v });
    }
    setSchemaAttributes(schemaAttrs);
    setCompatibilityRows(structuredClone(p.compatibility || []));
    setAttributesList(extraAttrs);
    setCustomFieldsList(Object.entries(p.customFields || {}).map(([key, value]) => ({ key, value })));
    setSeoTitle(p.seoTitle || '');
    setSeoDescription(p.seoDescription || '');
    setEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const extraAttributes = Object.fromEntries(attributesList.filter((a) => a.key.trim()).map((a) => [a.key.trim(), a.value.trim()]));
      const attributes = { ...extraAttributes, ...schemaAttributes };
      const customFields = Object.fromEntries(customFieldsList.filter((a) => a.key.trim()).map((a) => [a.key.trim(), a.value.trim()]));
      const payload = {
        title: title.trim(),
        sku: sku.trim(),
        barcode: barcode.trim(),
        price: Number(price),
        compareAtPrice: compareAtPrice.trim() ? Number(compareAtPrice) : undefined,
        costPrice: Number(costPrice),
        stock: Number(stock),
        lowStockThreshold: Number(lowStockThreshold) || 5,
        weightKg: Number(weightKg) || 0,
        dimensionsCm: dimensionsCm.trim(),
        type,
        status,
        categoryId,
        tags: tagsText.split(',').map((t) => t.trim()).filter(Boolean),
        description: description.trim(),
        images: images.length > 0 ? images : [IMAGE_LIBRARY[0].url],
        videos,
        videoUrl: videos[0] || videoUrl.trim() || undefined,
        downloadUrl: downloadUrl.trim() || undefined,
        featured,
        taxable,
        variants,
        productOptions,
        volumeTiers: volumeTiers.filter((v) => v.minQty > 0 && v.discountPercent > 0),
        bundleItems: bundleItems.filter((b) => b.productId && b.quantity > 0),
        subscriptionInterval: subscriptionInterval || undefined,
        subscriptionDiscountPercent: subscriptionInterval ? Number(subscriptionDiscountPercent) || 0 : undefined,
        attributes,
        customFields,
        compatibility: compatibilityRows.filter((c) => c.make.trim() || c.model.trim()),
        seoTitle: seoTitle.trim() || title.trim(),
        seoDescription: seoDescription.trim() || description.trim().slice(0, 155),
      };

      if (editing) {
        await apiRequest(`/stores/${store.id}/catalog/products/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        pushToast('success', `Saved "${payload.title}" with ${variants.length} variants & ${productOptions.length} options.`);
      } else {
        await apiRequest(`/stores/${store.id}/catalog/products`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        pushToast('success', `Created "${payload.title}" in catalog.`);
      }
      setEditorOpen(false);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to save product.');
    }
  };

  const generateVariantsFromAxes = () => {
    const vals1 = varAxis1Values.split(',').map((s) => s.trim()).filter(Boolean);
    const vals2 = varAxis2Values.split(',').map((s) => s.trim()).filter(Boolean);
    if (vals1.length === 0) {
      pushToast('info', 'Enter comma-separated values in Option 1 (e.g. Small, Medium, Large).');
      return;
    }
    const basePrice = Number(price) || 100;
    const baseCost = Number(costPrice) || 40;
    const generated: ProductVariant[] = [];
    const combinations = vals2.length > 0 ? vals1.flatMap((a) => vals2.map((b) => [a, b] as const)) : vals1.map((a) => [a] as const);

    combinations.forEach((combo, idx) => {
      const label = combo.join(' / ');
      const suffix = combo.map((c) => c.slice(0, 3).toUpperCase().replace(/[^A-Z0-9]/g, '')).join('-');
      const options: Record<string, string> = { [varAxis1Name || 'Option']: combo[0] };
      if (combo[1] && varAxis2Name) options[varAxis2Name] = combo[1];
      generated.push({
        id: `var_${Date.now().toString(36)}_${idx}`,
        sku: `${sku || 'SKU'}-${suffix}`,
        barcode: barcode ? `${barcode}${idx + 1}` : '',
        title: label,
        options,
        price: basePrice,
        costPrice: baseCost,
        stock: Math.max(1, Math.floor((Number(stock) || 15) / combinations.length)),
        weightKg: Number(weightKg) || 1,
      });
    });
    setVariants(generated);
    pushToast('success', `Generated ${generated.length} product variants.`);
  };

  const addProductOption = (optType: ProductOptionType) => {
    const base: ProductOption = {
      id: `opt_${Date.now().toString(36)}`,
      name:
        optType === 'swatch'
          ? 'Color Finish'
          : optType === 'checkbox'
            ? 'Optional Add-Ons'
            : optType === 'text'
              ? 'Custom Monogram / Engraving'
              : optType === 'date'
                ? 'Preferred Delivery Date'
                : 'Select Configuration',
      type: optType,
      required: optType === 'dropdown' || optType === 'radio' || optType === 'swatch',
      placeholder: optType === 'text' ? 'Enter custom text (max 32 chars)' : undefined,
      priceDelta: optType === 'text' ? 15 : 0,
      choices:
        optType === 'text' || optType === 'date'
          ? undefined
          : [
              { id: `ch_${Date.now().toString(36)}_1`, label: optType === 'swatch' ? 'Ivory Sand' : 'Standard', priceDelta: 0, colorHex: optType === 'swatch' ? '#E7DFD3' : undefined },
              { id: `ch_${Date.now().toString(36)}_2`, label: optType === 'swatch' ? 'Obsidian Matte' : 'Premium Edition', priceDelta: 15, colorHex: optType === 'swatch' ? '#1E242B' : undefined },
            ],
    };
    setProductOptions((prev) => [...prev, base]);
  };

  const handleDuplicate = async (p: Product) => {
    try {
      await apiRequest(`/stores/${store.id}/catalog/products/${p.id}/duplicate`, { method: 'POST' });
      pushToast('success', `Duplicated "${p.title}" as draft.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Duplicate failed.');
    }
  };

  const handleDelete = async (p: Product) => {
    try {
      await apiRequest(`/stores/${store.id}/catalog/products/${p.id}`, { method: 'DELETE' });
      pushToast('info', `Removed "${p.title}".`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleBulk = async (action: 'activate' | 'draft' | 'archive' | 'price_adjust', percent?: number) => {
    try {
      const res = await apiRequest<{ updatedCount: number }>(`/stores/${store.id}/catalog/products/bulk`, {
        method: 'POST',
        body: JSON.stringify({ ids: selectedIds, action, percent }),
      });
      pushToast('success', `Updated ${res.updatedCount} products.`);
      setSelectedIds([]);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Bulk action failed.');
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/stores/${store.id}/catalog/categories`, {
        method: 'POST',
        body: JSON.stringify({ name: catName, description: catDesc, parentId: catParentId || null }),
      });
      setCatName('');
      setCatDesc('');
      setCatParentId('');
      pushToast('success', 'Category created.');
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to create category.');
    }
  };

  const handleDeleteCategory = async (cat: Category) => {
    try {
      await apiRequest(`/stores/${store.id}/catalog/categories/${cat.id}`, { method: 'DELETE' });
      pushToast('info', `Removed category "${cat.name}".`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to delete category.');
    }
  };

  const handleCsvImport = async () => {
    try {
      const res = await apiRequest<{ importedCount: number }>(`/stores/${store.id}/catalog/products/import-csv`, {
        method: 'POST',
        body: JSON.stringify({ csv: csvText }),
      });
      pushToast('success', `Imported ${res.importedCount} products from CSV.`);
      setCsvOpen(false);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'CSV import failed.');
    }
  };

  const exportCsv = () => {
    const rows = [
      ['title', 'sku', 'type', 'status', 'price', 'compareAtPrice', 'costPrice', 'stock', 'variants', 'options'],
      ...products.map((p) => [
        p.title,
        p.sku,
        p.type,
        p.status,
        String(p.price),
        String(p.compareAtPrice ?? ''),
        String(p.costPrice),
        String(p.stock),
        String(p.variants.length),
        String(p.productOptions?.length ?? 0),
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${store.slug}-catalog.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const generateAiCopy = async (task: 'description' | 'seo') => {
    if (!title.trim()) {
      pushToast('info', 'Enter a product title first.');
      return;
    }
    setAiBusy(true);
    try {
      const res = await apiRequest<{ output: string }>(`/stores/${store.id}/growth/ai-assist`, {
        method: 'POST',
        body: JSON.stringify({ task, productTitle: title, notes: `Type: ${type}, SKU: ${sku}` }),
      });
      if (task === 'description') setDescription(res.output);
      else setSeoDescription(res.output.slice(0, 155));
      pushToast('success', `Generated ${task} via AI adapter.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'AI assist unavailable.');
    } finally {
      setAiBusy(false);
    }
  };

  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name || 'General';
  const liveProfit = (Number(price) || 0) - (Number(costPrice) || 0);
  const liveMargin = Number(price) > 0 ? Math.round((liveProfit / Number(price)) * 100) : 0;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Product Catalog & Options Studio"
        description="Manage physical, digital, downloadable, service, bundle, and subscription products with variants, custom options & modifiers, volume pricing, and categories."
        actions={
          <>
            <button
              type="button"
              onClick={() => setCsvOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 rounded-md whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Import CSV
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 rounded-md whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#1875F0] hover:bg-[#1261C9] rounded-md whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add New Product
            </button>
          </>
        }
      />

      {/* Top Sub-Navigation: Products | Categories */}
      <div className="flex items-center gap-2 border-b border-[#DCE3EC] dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setSectionTab('products')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md ${
            sectionTab === 'products' ? 'bg-[#1875F0] text-white' : 'text-[#5C6B7A] dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800'
          }`}
        >
          <Package className="w-3.5 h-3.5" /> Products ({products.length})
        </button>
        <button
          type="button"
          onClick={() => setSectionTab('categories')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md ${
            sectionTab === 'categories' ? 'bg-[#1875F0] text-white' : 'text-[#5C6B7A] dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800'
          }`}
        >
          <FolderTree className="w-3.5 h-3.5" /> Categories & Subcategories ({categories.length})
        </button>
      </div>

      {sectionTab === 'categories' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleCreateCategory} className="lg:col-span-4 bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-lg p-5 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-[#1C2532] dark:text-white">Create Category</h3>
            <div>
              <label className="block text-xs font-medium text-[#5C6B7A] mb-1">Category Name</label>
              <input
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="e.g. Festive Editions"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5C6B7A] mb-1">Parent Category (Optional)</label>
              <select
                value={catParentId}
                onChange={(e) => setCatParentId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md"
              >
                <option value="">None (Top-Level Category)</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5C6B7A] mb-1">Description</label>
              <textarea
                rows={2}
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Category merchandising notes..."
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md"
              />
            </div>
            <button type="submit" className="w-full py-2 text-xs font-semibold text-white bg-[#1875F0] hover:bg-[#1261C9] rounded-md">
              Add Category
            </button>
          </form>

          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-lg divide-y divide-[#DCE3EC] dark:divide-slate-800">
            {categories.map((c) => {
              const parent = categories.find((p) => p.id === c.parentId);
              const count = products.filter((p) => p.categoryId === c.id).length;
              return (
                <div key={c.id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[#1C2532] dark:text-white">
                      {parent ? `${parent.name} / ` : ''}
                      {c.name}
                    </p>
                    <p className="text-xs text-[#5C6B7A] mt-0.5">{c.description || `/${c.slug}`}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-xs font-mono-tabular text-[#5C6B7A]">{count} items</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(c)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                      aria-label={`Delete ${c.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <>
          {/* Filter Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative min-w-[220px] flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  aria-label="Search products"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search title, SKU, barcode, tag..."
                  className="w-full pl-9 pr-3 py-1.5 text-sm bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded-md"
                />
              </div>
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded-md"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded-md"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select
                aria-label="Filter by product type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded-md"
              >
                <option value="all">All Types</option>
                <option value="physical">Physical</option>
                <option value="digital">Digital</option>
                <option value="downloadable">Downloadable</option>
                <option value="bundle">Bundle</option>
                <option value="subscription">Subscription</option>
                <option value="service">Service</option>
              </select>
            </div>

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs bg-white dark:bg-slate-900 border border-[#1875F0]/40 px-3 py-1.5 rounded-md">
                <span className="font-semibold text-[#1C2532] dark:text-white">{selectedIds.length} selected:</span>
                <button type="button" onClick={() => handleBulk('activate')} className="px-2.5 py-1 bg-[#1875F0] text-white rounded font-medium">
                  Publish
                </button>
                <button type="button" onClick={() => handleBulk('draft')} className="px-2.5 py-1 border border-[#CBD5E1] dark:border-slate-700 rounded">
                  Draft
                </button>
                <button type="button" onClick={() => handleBulk('archive')} className="px-2.5 py-1 border border-[#CBD5E1] dark:border-slate-700 rounded">
                  Archive
                </button>
                <div className="flex items-center gap-1 pl-2 border-l border-[#DCE3EC] dark:border-slate-700">
                  <input
                    type="number"
                    value={bulkPercent}
                    onChange={(e) => setBulkPercent(e.target.value)}
                    className="w-14 px-1.5 py-1 text-xs font-mono-tabular border border-[#CBD5E1] dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                    aria-label="Bulk price adjustment percentage"
                  />
                  <button
                    type="button"
                    onClick={() => handleBulk('price_adjust', Number(bulkPercent))}
                    className="inline-flex items-center gap-0.5 px-2 py-1 bg-[#1C2532] text-white rounded font-medium"
                  >
                    <Percent className="w-3 h-3" /> Adjust Price
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Product Table */}
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-14 rounded-lg bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <EmptyState
              title="No products match your filter"
              description="Create your first physical, digital, bundle, or subscription product with variants and custom options."
              actionLabel="Add New Product"
              onAction={openCreate}
            />
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[#F4F6F9] dark:bg-slate-800/50 text-xs text-[#5C6B7A] border-b border-[#DCE3EC] dark:border-slate-800">
                    <tr>
                      <th className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label="Select all products"
                          checked={selectedIds.length === products.length && products.length > 0}
                          onChange={(e) => setSelectedIds(e.target.checked ? products.map((p) => p.id) : [])}
                        />
                      </th>
                      <th className="text-left px-3 py-3 font-semibold">Product</th>
                      <th className="text-left px-3 py-3 font-semibold">SKU / Type</th>
                      <th className="text-left px-3 py-3 font-semibold">Status</th>
                      <th className="text-right px-3 py-3 font-semibold">Price / Margin</th>
                      <th className="text-right px-3 py-3 font-semibold">Stock</th>
                      <th className="text-right px-4 py-3 font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE3EC] dark:divide-slate-800">
                    {products.map((p) => {
                      const margin = p.price > 0 ? Math.round(((p.price - p.costPrice) / p.price) * 100) : 0;
                      const low = p.type === 'physical' && p.stock <= p.lowStockThreshold;
                      const optCount = p.productOptions?.length || 0;
                      return (
                        <tr key={p.id} className="hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              aria-label={`Select ${p.title}`}
                              checked={selectedIds.includes(p.id)}
                              onChange={(e) =>
                                setSelectedIds((prev) => (e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)))
                              }
                            />
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-3">
                              <SafeImage
                                src={p.images[0]}
                                alt={p.title}
                                className="w-10 h-10 rounded object-cover border border-[#DCE3EC] dark:border-slate-700 shrink-0"
                              />
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => openEdit(p)}
                                  className="font-semibold text-[#1C2532] dark:text-white hover:text-[#1875F0] text-left truncate block max-w-xs"
                                >
                                  {p.title}
                                </button>
                                <div className="text-xs text-[#5C6B7A]">
                                  {categoryName(p.categoryId)}
                                  {p.variants.length > 0 ? ` · ${p.variants.length} variants` : ''}
                                  {optCount > 0 ? ` · ${optCount} options` : ''}
                                  {p.volumeTiers.length > 0 ? ` · ${p.volumeTiers.length} tiers` : ''}
                                  {p.featured ? ' · Featured' : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-mono-tabular text-xs text-[#1C2532] dark:text-slate-200">{p.sku}</div>
                            <div className="text-xs text-[#5C6B7A] capitalize">{p.type}</div>
                          </td>
                          <td className="px-3 py-3">
                            <StatusText
                              label={p.status}
                              tone={p.status === 'active' ? 'success' : p.status === 'draft' ? 'warning' : 'neutral'}
                            />
                          </td>
                          <td className="px-3 py-3 text-right">
                            <div className="font-mono-tabular font-semibold text-[#1C2532] dark:text-slate-100">
                              {formatMoney(p.price, store.defaultCurrency)}
                              {p.compareAtPrice && p.compareAtPrice > p.price && (
                                <span className="ml-1.5 text-[11px] line-through text-slate-400">
                                  {formatMoney(p.compareAtPrice, store.defaultCurrency)}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#5C6B7A] font-mono-tabular">{margin}% margin</div>
                          </td>
                          <td className="px-3 py-3 text-right">
                            <span className={`font-mono-tabular text-xs font-semibold ${low ? 'text-amber-700 dark:text-amber-400' : 'text-slate-700 dark:text-slate-300'}`}>
                              {p.stock} {low ? '(Low)' : ''}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEdit(p)}
                                className="px-2.5 py-1 text-xs font-semibold text-[#1875F0] hover:bg-[#EBF3FF] dark:hover:bg-slate-800 rounded"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicate(p)}
                                aria-label={`Duplicate ${p.title}`}
                                className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(p)}
                                aria-label={`Delete ${p.title}`}
                                className="p-1.5 text-slate-500 hover:text-rose-600 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* 4-Tab Flexible Product Studio Modal */}
      <Modal
        open={editorOpen}
        title={editing ? `Edit Product — ${editing.sku}` : 'Create Product'}
        onClose={() => setEditorOpen(false)}
        maxWidth="max-w-4xl"
      >
        <form onSubmit={handleSave} className="space-y-5">
          {/* Studio Tabs */}
          <div className="flex flex-wrap gap-1.5 border-b border-[#DCE3EC] dark:border-slate-800 pb-3">
            {(
              [
                ['general', '1. General & Media'],
                ['variants', `2. Variants (${variants.length}) & Options (${productOptions.length})`],
                ['inventory', '3. Inventory, Pricing Tiers & Delivery'],
                ['seo', '4. Attributes, Custom Fields & SEO'],
              ] as const
            ).map(([tabId, label]) => (
              <button
                key={tabId}
                type="button"
                onClick={() => setEditorTab(tabId)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition ${
                  editorTab === tabId
                    ? 'bg-[#1875F0] text-white'
                    : 'bg-[#F4F6F9] dark:bg-slate-800 text-[#5C6B7A] dark:text-slate-300 hover:text-[#1C2532]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* TAB 1: GENERAL & MEDIA */}
          {editorTab === 'general' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="prod-title" className="block text-xs font-semibold text-[#1C2532] dark:text-slate-300 mb-1">Product Title</label>
                  <input
                    id="prod-title"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Hand-Cast Bronze Table Lamp"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md"
                  />
                </div>
                <div>
                  <label htmlFor="prod-status" className="block text-xs font-semibold text-[#1C2532] dark:text-slate-300 mb-1">Visibility</label>
                  <select id="prod-status" value={status} onChange={(e) => setStatus(e.target.value as Product['status'])} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md">
                    <option value="active">Active (Published)</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="prod-sku" className="block text-xs font-semibold text-[#1C2532] dark:text-slate-300 mb-1">SKU</label>
                  <input id="prod-sku" required value={sku} onChange={(e) => setSku(e.target.value)} className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md" />
                </div>
                <div>
                  <label htmlFor="prod-barcode" className="block text-xs font-semibold text-[#1C2532] dark:text-slate-300 mb-1">Barcode / UPC / EAN</label>
                  <input id="prod-barcode" value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="890142000999" className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md" />
                </div>
                <div>
                  <label htmlFor="prod-type" className="block text-xs font-semibold text-[#1C2532] dark:text-slate-300 mb-1">Product Type</label>
                  <select id="prod-type" value={type} onChange={(e) => setType(e.target.value as ProductType)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md">
                    <option value="physical">Physical Product</option>
                    <option value="digital">Digital License</option>
                    <option value="downloadable">Downloadable File</option>
                    <option value="service">Service / Booking</option>
                    <option value="bundle">Product Bundle</option>
                    <option value="subscription">Recurring Subscription</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="prod-price" className="block text-xs font-semibold text-[#1C2532] dark:text-slate-300 mb-1">Base Price ({store.defaultCurrency})</label>
                  <input id="prod-price" type="number" step="0.01" min="0" required value={price} onChange={(e) => setPrice(e.target.value)} className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md" />
                </div>
                <div>
                  <label htmlFor="prod-compare" className="block text-xs font-semibold text-[#1C2532] dark:text-slate-300 mb-1">Compare-At / MRP ({store.defaultCurrency})</label>
                  <input id="prod-compare" type="number" step="0.01" min="0" value={compareAtPrice} onChange={(e) => setCompareAtPrice(e.target.value)} placeholder="Optional strike-through price" className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md" />
                </div>
                <div>
                  <label htmlFor="prod-cost" className="block text-xs font-semibold text-[#1C2532] dark:text-slate-300 mb-1">
                    Unit Cost — <span className="text-[#008A4B] font-mono-tabular">{liveMargin}% margin ({formatMoney(liveProfit, store.defaultCurrency)})</span>
                  </label>
                  <input id="prod-cost" type="number" step="0.01" min="0" value={costPrice} onChange={(e) => setCostPrice(e.target.value)} className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md" />
                </div>
                <div>
                  <label htmlFor="prod-cat" className="block text-xs font-semibold text-[#1C2532] dark:text-slate-300 mb-1">Category</label>
                  <select id="prod-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md">
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="prod-tags" className="block text-xs font-semibold text-[#1C2532] dark:text-slate-300 mb-1">Search Tags (comma-separated)</label>
                  <input id="prod-tags" value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="handmade, brass, festive, bestseller" className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md" />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="prod-desc" className="block text-xs font-semibold text-[#1C2532] dark:text-slate-300">Rich Product Description</label>
                  <button type="button" onClick={() => generateAiCopy('description')} disabled={aiBusy} className="inline-flex items-center gap-1 text-xs font-semibold text-[#1875F0] hover:underline disabled:opacity-50">
                    <Sparkles className="w-3.5 h-3.5" />
                    {aiBusy ? 'Generating...' : 'AI Copy Assist'}
                  </button>
                </div>
                <textarea id="prod-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Materials, craft specifications, care notes..." className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md" />
              </div>

              {/* Multi-Image Gallery & Video URL */}
              <div className="p-4 rounded-lg bg-[#F8FAFC] dark:bg-slate-950 border border-[#DCE3EC] dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#1C2532] dark:text-slate-200">Product Image Gallery ({images.length} selected — click library items to toggle)</p>
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 text-[#1C2532] dark:text-slate-200 hover:bg-[#F1F5F9] dark:hover:bg-slate-800">
                    Upload Image
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        if (file.size > 5 * 1024 * 1024) {
                          pushToast('error', 'Image must be 5 MB or smaller.');
                          return;
                        }
                        try {
                          const dataUrl = await new Promise<string>((resolve, reject) => {
                            const reader = new FileReader();
                            reader.onload = () => resolve(String(reader.result || ''));
                            reader.onerror = () => reject(new Error('Failed to read image file.'));
                            reader.readAsDataURL(file);
                          });
                          const dataBase64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
                          const uploaded = await apiRequest<{ url: string }>(`/stores/${store.id}/catalog/media`, {
                            method: 'POST',
                            body: JSON.stringify({
                              filename: file.name,
                              contentType: file.type || 'image/png',
                              dataBase64,
                            }),
                          });
                          setImages((prev) => [...prev, uploaded.url]);
                          pushToast('success', `Uploaded ${file.name}`);
                        } catch (err) {
                          pushToast('error', err instanceof Error ? err.message : 'Image upload failed.');
                        }
                      }}
                    />
                  </label>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {IMAGE_LIBRARY.map((img) => {
                    const active = images.includes(img.url);
                    return (
                      <button
                        key={img.url}
                        type="button"
                        onClick={() =>
                          setImages((prev) =>
                            prev.includes(img.url)
                              ? prev.length > 1
                                ? prev.filter((x) => x !== img.url)
                                : prev
                              : [...prev, img.url],
                          )
                        }
                        className={`rounded-md overflow-hidden border-2 transition-colors ${active ? 'border-[#1875F0] ring-1 ring-[#1875F0]/40' : 'border-transparent opacity-75 hover:opacity-100'}`}
                      >
                        <SafeImage src={img.url} alt={img.label} className="w-full h-14 object-cover" />
                      </button>
                    );
                  })}
                </div>
                {/* Selected & Uploaded Images + Videos */}
                {(images.length > 0 || videos.length > 0) && (
                  <div className="flex flex-wrap gap-2">
                    {images.map((url, idx) => (
                      <div key={`img-${idx}-${url}`} className="relative w-20 h-16 rounded-md overflow-hidden border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900">
                        <SafeImage src={url} alt={`Product image ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          aria-label="Remove image"
                          onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/70 text-white text-[10px] flex items-center justify-center hover:bg-rose-600"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    {videos.map((vUrl, idx) => (
                      <div key={`vid-${idx}-${vUrl}`} className="relative w-28 h-16 rounded-md overflow-hidden border border-[#1875F0] bg-black">
                        <video src={vUrl} className="w-full h-full object-cover" muted playsInline />
                        <span className="absolute bottom-0.5 left-1 text-[9px] font-semibold px-1 rounded bg-black/70 text-white">VIDEO</span>
                        <button
                          type="button"
                          aria-label="Remove video"
                          onClick={() => setVideos((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/70 text-white text-[10px] flex items-center justify-center hover:bg-rose-600"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex gap-2">
                    <input
                      value={customImageUrl}
                      onChange={(e) => setCustomImageUrl(e.target.value)}
                      placeholder="Add image URL (https://...)"
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded-md"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (customImageUrl.trim()) {
                          setImages((prev) => [...prev, customImageUrl.trim()]);
                          setCustomImageUrl('');
                        }
                      }}
                      className="px-2.5 py-1.5 text-xs font-semibold bg-[#1C2532] text-white rounded-md"
                    >
                      Add
                    </button>
                    <label className="px-2.5 py-1.5 text-xs font-semibold bg-[#1875F0] hover:bg-[#1261C9] text-white rounded-md cursor-pointer whitespace-nowrap">
                      Upload Image
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="sr-only"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          try {
                            const res = await uploadStoreMedia(store.id, file);
                            setImages((prev) => [...prev, res.url]);
                            pushToast('success', `Uploaded ${file.name} (${res.storage}).`);
                          } catch (err) {
                            pushToast('error', err instanceof Error ? err.message : 'Image upload failed.');
                          }
                        }}
                      />
                    </label>
                  </div>

                  <div className="flex gap-2">
                    <input
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      placeholder="Add video URL (MP4/WebM/YouTube)"
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded-md"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (videoUrl.trim()) {
                          setVideos((prev) => [...prev, videoUrl.trim()]);
                          setVideoUrl('');
                        }
                      }}
                      className="px-2.5 py-1.5 text-xs font-semibold bg-[#1C2532] text-white rounded-md"
                    >
                      Add
                    </button>
                    <label className="px-2.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-md cursor-pointer whitespace-nowrap">
                      Upload Video
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime"
                        className="sr-only"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          if (file.size > 25 * 1024 * 1024) {
                            pushToast('error', 'Video must be 25 MB or smaller.');
                            return;
                          }
                          try {
                            const res = await uploadStoreMedia(store.id, file);
                            setVideos((prev) => [...prev, res.url]);
                            pushToast('success', `Uploaded video ${file.name} (${res.storage}).`);
                          } catch (err) {
                            pushToast('error', err instanceof Error ? err.message : 'Video upload failed.');
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-6 text-xs text-[#1C2532] dark:text-slate-300">
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
                  Feature on Storefront Homepage
                </label>
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={taxable} onChange={(e) => setTaxable(e.target.checked)} />
                  Charge GST / VAT / Sales Tax on this product
                </label>
              </div>
            </div>
          )}

          {/* TAB 2: VARIANTS & PRODUCT OPTIONS MODIFIERS */}
          {editorTab === 'variants' && (
            <div className="space-y-6">
              {/* Variant Matrix Builder */}
              <div className="p-4 rounded-lg border border-[#DCE3EC] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-[#1C2532] dark:text-white flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-[#1875F0]" /> SKU Variants (Size, Finish, Weight)
                    </h4>
                    <p className="text-[11px] text-[#5C6B7A]">Each variant tracks its own SKU, price, and stock level.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setVariants((prev) => [
                        ...prev,
                        {
                          id: `var_${Date.now().toString(36)}`,
                          sku: `${sku || 'SKU'}-V${prev.length + 1}`,
                          barcode: '',
                          title: `Variant ${prev.length + 1}`,
                          options: { Edition: `Variant ${prev.length + 1}` },
                          price: Number(price) || 100,
                          costPrice: Number(costPrice) || 40,
                          stock: 10,
                          weightKg: Number(weightKg) || 1,
                        },
                      ])
                    }
                    className="px-2.5 py-1 text-xs font-semibold text-[#1875F0] border border-[#1875F0] rounded hover:bg-[#1875F0] hover:text-white"
                  >
                    + Add Variant Row
                  </button>
                </div>

                {industryConfig && industryConfig.variantPresets.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-slate-500">Industry Presets:</span>
                    {industryConfig.variantPresets.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          if (preset.axes[0]) {
                            setVarAxis1Name(preset.axes[0].name);
                            setVarAxis1Values(preset.axes[0].defaultValues.join(', '));
                          }
                          if (preset.axes[1]) {
                            setVarAxis2Name(preset.axes[1].name);
                            setVarAxis2Values(preset.axes[1].defaultValues.join(', '));
                          } else {
                            setVarAxis2Values('');
                          }
                        }}
                        className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 hover:border-[#1875F0] text-slate-700 dark:text-slate-200"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* Auto-Generate Matrix Helper */}
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-2 border-t border-[#DCE3EC] dark:border-slate-800">
                  <input value={varAxis1Name} onChange={(e) => setVarAxis1Name(e.target.value)} placeholder="Axis 1 (Size)" className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded" />
                  <input value={varAxis1Values} onChange={(e) => setVarAxis1Values(e.target.value)} placeholder="S, M, L" className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded" />
                  <input value={varAxis2Name} onChange={(e) => setVarAxis2Name(e.target.value)} placeholder="Axis 2 (Finish)" className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded" />
                  <input value={varAxis2Values} onChange={(e) => setVarAxis2Values(e.target.value)} placeholder="Brass, Matte (opt)" className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded" />
                  <button type="button" onClick={generateVariantsFromAxes} className="px-3 py-1.5 text-xs font-semibold bg-[#1C2532] text-white rounded">
                    Auto-Generate
                  </button>
                </div>

                {variants.length > 0 && (
                  <div className="space-y-2 max-h-48 overflow-y-auto pt-1">
                    {variants.map((v, idx) => (
                      <div key={v.id} className="grid grid-cols-12 gap-2 items-center bg-white dark:bg-slate-900 p-2 rounded border border-[#DCE3EC] dark:border-slate-800">
                        <input
                          value={v.title}
                          onChange={(e) => setVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)))}
                          placeholder="Title"
                          className="col-span-4 px-2 py-1 text-xs border border-[#CBD5E1] dark:border-slate-700 rounded bg-transparent"
                        />
                        <input
                          value={v.sku}
                          onChange={(e) => setVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, sku: e.target.value } : x)))}
                          placeholder="SKU"
                          className="col-span-3 px-2 py-1 text-xs font-mono-tabular border border-[#CBD5E1] dark:border-slate-700 rounded bg-transparent"
                        />
                        <input
                          type="number"
                          step="0.01"
                          value={v.price}
                          onChange={(e) => setVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, price: Number(e.target.value) } : x)))}
                          placeholder="Price"
                          className="col-span-2 px-2 py-1 text-xs font-mono-tabular border border-[#CBD5E1] dark:border-slate-700 rounded bg-transparent"
                        />
                        <input
                          type="number"
                          value={v.stock}
                          onChange={(e) => setVariants((prev) => prev.map((x, i) => (i === idx ? { ...x, stock: Number(e.target.value) } : x)))}
                          placeholder="Stock"
                          className="col-span-2 px-2 py-1 text-xs font-mono-tabular border border-[#CBD5E1] dark:border-slate-700 rounded bg-transparent"
                        />
                        <button
                          type="button"
                          onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                          className="col-span-1 text-slate-400 hover:text-rose-600 flex justify-center"
                          aria-label="Remove variant"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Product Options & Price Modifiers Builder */}
              <div className="p-4 rounded-lg border border-[#DCE3EC] dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-[#1C2532] dark:text-white flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-[#1875F0]" /> Custom Product Options & Price Modifiers
                    </h4>
                    <p className="text-[11px] text-[#5C6B7A]">Add color swatches, dropdowns, radio selectors, paid checkboxes (gift wrap), custom engraving text, or date pickers.</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['swatch', '+ Color Swatch'],
                        ['dropdown', '+ Dropdown'],
                        ['radio', '+ Radio'],
                        ['checkbox', '+ Checkbox Add-On'],
                        ['text', '+ Engraving Text'],
                        ['date', '+ Date Picker'],
                      ] as const
                    ).map(([optType, label]) => (
                      <button
                        key={optType}
                        type="button"
                        onClick={() => addProductOption(optType)}
                        className="px-2 py-1 text-[11px] font-semibold border border-[#CBD5E1] dark:border-slate-700 rounded hover:border-[#1875F0] hover:text-[#1875F0]"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {productOptions.length === 0 ? (
                  <p className="text-xs text-[#5C6B7A] py-3 text-center border border-dashed border-[#DCE3EC] dark:border-slate-800 rounded">
                    No custom product options yet. Click any option type above to let shoppers personalize this item.
                  </p>
                ) : (
                  <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                    {productOptions.map((opt, optIdx) => (
                      <div key={opt.id} className="p-3 rounded-md border border-[#DCE3EC] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-950 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            value={opt.name}
                            onChange={(e) => setProductOptions((prev) => prev.map((x, i) => (i === optIdx ? { ...x, name: e.target.value } : x)))}
                            className="flex-1 min-w-[160px] px-2.5 py-1 text-xs font-semibold bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded"
                            placeholder="Option label"
                          />
                          <span className="px-2 py-1 text-[11px] font-mono-tabular bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-700 rounded uppercase">
                            {opt.type}
                          </span>
                          <label className="inline-flex items-center gap-1.5 text-xs text-[#5C6B7A]">
                            <input
                              type="checkbox"
                              checked={opt.required}
                              onChange={(e) => setProductOptions((prev) => prev.map((x, i) => (i === optIdx ? { ...x, required: e.target.checked } : x)))}
                            />
                            Required
                          </label>
                          <button
                            type="button"
                            onClick={() => setProductOptions((prev) => prev.filter((_, i) => i !== optIdx))}
                            className="p-1 text-slate-400 hover:text-rose-600"
                            aria-label="Delete option"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {(opt.type === 'text' || opt.type === 'date') ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {opt.type === 'text' && (
                              <input
                                value={opt.placeholder || ''}
                                onChange={(e) => setProductOptions((prev) => prev.map((x, i) => (i === optIdx ? { ...x, placeholder: e.target.value } : x)))}
                                placeholder="Input placeholder hint"
                                className="px-2.5 py-1 text-xs bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded"
                              />
                            )}
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] text-[#5C6B7A]">Price Surcharge (+{store.defaultCurrency}):</span>
                              <input
                                type="number"
                                step="0.01"
                                value={opt.priceDelta ?? opt.priceModifier ?? 0}
                                onChange={(e) => setProductOptions((prev) => prev.map((x, i) => (i === optIdx ? { ...x, priceDelta: Number(e.target.value), priceModifier: Number(e.target.value) } : x)))}
                                className="w-24 px-2 py-1 text-xs font-mono-tabular bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded"
                              />
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            {(opt.choices || []).map((ch, chIdx) => (
                              <div key={ch.id || chIdx} className="flex items-center gap-2">
                                {opt.type === 'swatch' && (
                                  <input
                                    type="color"
                                    value={ch.colorHex || '#1875F0'}
                                    onChange={(e) =>
                                      setProductOptions((prev) =>
                                        prev.map((x, i) =>
                                          i === optIdx
                                            ? { ...x, choices: (x.choices || []).map((c, j) => (j === chIdx ? { ...c, colorHex: e.target.value } : c)) }
                                            : x,
                                        ),
                                      )
                                    }
                                    className="w-7 h-7 rounded border border-[#CBD5E1] cursor-pointer"
                                  />
                                )}
                                <input
                                  value={ch.label}
                                  onChange={(e) =>
                                    setProductOptions((prev) =>
                                      prev.map((x, i) =>
                                        i === optIdx
                                          ? { ...x, choices: (x.choices || []).map((c, j) => (j === chIdx ? { ...c, label: e.target.value } : c)) }
                                          : x,
                                      ),
                                    )
                                  }
                                  placeholder="Choice label"
                                  className="flex-1 px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded"
                                />
                                <input
                                  type="number"
                                  step="0.01"
                                  value={ch.priceDelta ?? ch.priceModifier ?? 0}
                                  onChange={(e) =>
                                    setProductOptions((prev) =>
                                      prev.map((x, i) =>
                                        i === optIdx
                                          ? { ...x, choices: (x.choices || []).map((c, j) => (j === chIdx ? { ...c, priceDelta: Number(e.target.value), priceModifier: Number(e.target.value) } : c)) }
                                          : x,
                                      ),
                                    )
                                  }
                                  placeholder="+/- Price"
                                  className="w-24 px-2 py-1 text-xs font-mono-tabular bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setProductOptions((prev) =>
                                      prev.map((x, i) => (i === optIdx ? { ...x, choices: (x.choices || []).filter((_, j) => j !== chIdx) } : x)),
                                    )
                                  }
                                  className="p-1 text-slate-400 hover:text-rose-600"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() =>
                                setProductOptions((prev) =>
                                  prev.map((x, i) =>
                                    i === optIdx
                                      ? {
                                          ...x,
                                          choices: [
                                            ...(x.choices || []),
                                            { id: `ch_${Date.now().toString(36)}`, label: 'New Choice', priceDelta: 0, colorHex: x.type === 'swatch' ? '#7C6245' : undefined },
                                          ],
                                        }
                                      : x,
                                  ),
                                )
                              }
                              className="text-[11px] font-semibold text-[#1875F0] hover:underline"
                            >
                              + Add Choice
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: INVENTORY, SHIPPING, DIGITAL, SUBSCRIPTIONS & VOLUME TIERS */}
          {editorTab === 'inventory' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1C2532] dark:text-slate-300 mb-1">Inventory On Hand</label>
                  <input type="number" min="0" value={stock} onChange={(e) => setStock(e.target.value)} className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1C2532] dark:text-slate-300 mb-1">Low-Stock Alert Threshold</label>
                  <input type="number" min="0" value={lowStockThreshold} onChange={(e) => setLowStockThreshold(e.target.value)} className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1C2532] dark:text-slate-300 mb-1">Weight (kg)</label>
                  <input type="number" step="0.05" min="0" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1C2532] dark:text-slate-300 mb-1">Dimensions (cm)</label>
                  <input value={dimensionsCm} onChange={(e) => setDimensionsCm(e.target.value)} placeholder="24 × 24 × 52 cm" className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-lg bg-[#F8FAFC] dark:bg-slate-950 border border-[#DCE3EC] dark:border-slate-800">
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-[#1C2532] dark:text-slate-300 mb-1">Digital / Downloadable Asset URL (delivered on Order Confirmation)</label>
                  <input value={downloadUrl} onChange={(e) => setDownloadUrl(e.target.value)} placeholder="https://cdn.example.com/files/guide.pdf" className="w-full px-3 py-2 text-xs font-mono-tabular bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1C2532] dark:text-slate-300 mb-1">Subscription Cadence</label>
                  <select value={subscriptionInterval} onChange={(e) => setSubscriptionInterval(e.target.value as 'weekly' | 'monthly' | 'quarterly' | '')} className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded-md">
                    <option value="">One-Time Purchase Only</option>
                    <option value="weekly">Weekly Subscribe & Save</option>
                    <option value="monthly">Monthly Subscribe & Save</option>
                    <option value="quarterly">Quarterly Subscribe & Save</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1C2532] dark:text-slate-300 mb-1">Subscriber Discount (%)</label>
                  <input type="number" min="0" max="80" value={subscriptionDiscountPercent} onChange={(e) => setSubscriptionDiscountPercent(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-tabular bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded-md" />
                </div>
              </div>

              {/* Bulk Volume Pricing Tiers */}
              <div className="p-4 rounded-lg border border-[#DCE3EC] dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#1C2532] dark:text-white">Wholesale / Bulk Volume Pricing Tiers</h4>
                  <button
                    type="button"
                    onClick={() => setVolumeTiers((prev) => [...prev, { minQty: 5, discountPercent: 10 }])}
                    className="text-xs font-semibold text-[#1875F0] hover:underline"
                  >
                    + Add Tier
                  </button>
                </div>
                {volumeTiers.map((tier, idx) => (
                  <div key={idx} className="flex items-center gap-3 text-xs">
                    <span>Buy</span>
                    <input
                      type="number"
                      min="2"
                      value={tier.minQty}
                      onChange={(e) => setVolumeTiers((prev) => prev.map((t, i) => (i === idx ? { ...t, minQty: Number(e.target.value) } : t)))}
                      className="w-20 px-2 py-1 font-mono-tabular border border-[#CBD5E1] dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                    />
                    <span>or more → save</span>
                    <input
                      type="number"
                      min="1"
                      max="80"
                      value={tier.discountPercent}
                      onChange={(e) => setVolumeTiers((prev) => prev.map((t, i) => (i === idx ? { ...t, discountPercent: Number(e.target.value) } : t)))}
                      className="w-20 px-2 py-1 font-mono-tabular border border-[#CBD5E1] dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                    />
                    <span>%</span>
                    <button type="button" onClick={() => setVolumeTiers((prev) => prev.filter((_, i) => i !== idx))} className="text-slate-400 hover:text-rose-600">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Bundle Components */}
              {type === 'bundle' && (
                <div className="p-4 rounded-lg border border-[#DCE3EC] dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-[#1C2532] dark:text-white">Included Bundle Items</h4>
                    <button
                      type="button"
                      onClick={() => {
                        const first = products[0];
                        if (first) setBundleItems((prev) => [...prev, { productId: first.id, title: first.title, quantity: 1 }]);
                      }}
                      className="text-xs font-semibold text-[#1875F0] hover:underline"
                    >
                      + Add Bundled Item
                    </button>
                  </div>
                  {bundleItems.map((bi, idx) => (
                    <div key={idx} className="flex items-center gap-2 text-xs">
                      <select
                        value={bi.productId}
                        onChange={(e) => {
                          const found = products.find((p) => p.id === e.target.value);
                          setBundleItems((prev) => prev.map((x, i) => (i === idx ? { ...x, productId: e.target.value, title: found?.title || x.title } : x)));
                        }}
                        className="flex-1 px-2 py-1 border border-[#CBD5E1] dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>{p.title} ({p.sku})</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min="1"
                        value={bi.quantity}
                        onChange={(e) => setBundleItems((prev) => prev.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x)))}
                        className="w-16 px-2 py-1 font-mono-tabular border border-[#CBD5E1] dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                      />
                      <button type="button" onClick={() => setBundleItems((prev) => prev.filter((_, i) => i !== idx))} className="text-slate-400 hover:text-rose-600">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: ATTRIBUTES, CUSTOM FIELDS & SEO */}
          {editorTab === 'seo' && (
            <div className="space-y-5">
              <DynamicAttributeForm
                industryConfig={industryConfig}
                attributes={schemaAttributes}
                onChangeAttributes={setSchemaAttributes}
                compatibility={compatibilityRows}
                onChangeCompatibility={setCompatibilityRows}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg border border-[#DCE3EC] dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-[#1C2532] dark:text-white">Product Specifications / Attributes</h4>
                    <button type="button" onClick={() => setAttributesList((prev) => [...prev, { key: '', value: '' }])} className="text-xs font-semibold text-[#1875F0] hover:underline">+ Add Spec</button>
                  </div>
                  {attributesList.map((row, idx) => (
                    <div key={idx} className="flex gap-2">
                      <input value={row.key} onChange={(e) => setAttributesList((p) => p.map((x, i) => (i === idx ? { ...x, key: e.target.value } : x)))} placeholder="Material / HSN" className="w-1/2 px-2 py-1 text-xs border border-[#CBD5E1] dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
                      <input value={row.value} onChange={(e) => setAttributesList((p) => p.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)))} placeholder="Value" className="w-1/2 px-2 py-1 text-xs border border-[#CBD5E1] dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
                      <button type="button" onClick={() => setAttributesList((p) => p.filter((_, i) => i !== idx))} className="text-slate-400 hover:text-rose-600"><X className="w-3.5 h-3.5" /></button>
                    </div>
                  ))}
                </div>

                <div className="p-4 rounded-lg border border-[#DCE3EC] dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-[#1C2532] dark:text-white">Custom Fields (Warranty, Certification)</h4>
                    <button type="button" onClick={() => setCustomFieldsList((prev) => [...prev, { key: '', value: '' }])} className="text-xs font-semibold text-[#1875F0] hover:underline">+ Add Field</button>
                  </div>
                  {customFieldsList.map((row, idx) => (
                    <div key={idx} className="flex gap-2">
                      <input value={row.key} onChange={(e) => setCustomFieldsList((p) => p.map((x, i) => (i === idx ? { ...x, key: e.target.value } : x)))} placeholder="Field Name" className="w-1/2 px-2 py-1 text-xs border border-[#CBD5E1] dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
                      <input value={row.value} onChange={(e) => setCustomFieldsList((p) => p.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)))} placeholder="Value" className="w-1/2 px-2 py-1 text-xs border border-[#CBD5E1] dark:border-slate-700 rounded bg-white dark:bg-slate-950" />
                      <button type="button" onClick={() => setCustomFieldsList((p) => p.filter((_, i) => i !== idx))} className="text-slate-400 hover:text-rose-600"><X className="w-3.5 h-3.5" /></button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-lg border border-[#DCE3EC] dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#1C2532] dark:text-white">Search Engine Optimization (SEO)</h4>
                  <button type="button" onClick={() => generateAiCopy('seo')} disabled={aiBusy} className="inline-flex items-center gap-1 text-xs font-semibold text-[#1875F0] hover:underline">
                    <Sparkles className="w-3.5 h-3.5" /> AI SEO Suggest
                  </button>
                </div>
                <input value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} placeholder="SEO Meta Title (under 60 chars)" className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md" />
                <textarea rows={2} value={seoDescription} onChange={(e) => setSeoDescription(e.target.value)} placeholder="SEO Meta Description (under 155 chars)" className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md" />
                <div className="p-3 rounded bg-[#F8FAFC] dark:bg-slate-950 border border-[#DCE3EC] dark:border-slate-800">
                  <p className="text-[11px] text-[#008A4B] font-mono-tabular">https://{store.slug}.storevize.store/p/{(title || 'product').toLowerCase().replace(/[^a-z0-9]+/g, '-')}</p>
                  <p className="text-sm font-semibold text-[#1875F0] mt-0.5">{seoTitle || title || 'Product Page Title'} | {store.name}</p>
                  <p className="text-xs text-[#5C6B7A] mt-0.5 line-clamp-2">{seoDescription || description || 'Live search engine snippet preview for your product listing.'}</p>
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE3EC] dark:border-slate-800">
            <button type="button" onClick={() => setEditorOpen(false)} className="px-4 py-2 text-xs font-semibold border border-[#CBD5E1] dark:border-slate-700 rounded-md">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-xs font-semibold text-white bg-[#1875F0] hover:bg-[#1261C9] rounded-md">
              {editing ? 'Save Product Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      </Modal>

      {/* CSV Import Modal */}
      <Modal open={csvOpen} title="Import Catalog via CSV" onClose={() => setCsvOpen(false)}>
        <div className="space-y-4">
          <p className="text-xs text-[#5C6B7A]">Provide CSV rows with headers <code className="font-mono-tabular">title,sku,price,stock,type</code>.</p>
          <textarea
            rows={6}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full p-3 font-mono-tabular text-xs bg-[#F8FAFC] dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-lg"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCsvOpen(false)} className="px-4 py-2 text-xs font-semibold border border-[#CBD5E1] dark:border-slate-700 rounded-md">
              Cancel
            </button>
            <button type="button" onClick={handleCsvImport} className="px-4 py-2 text-xs font-semibold text-white bg-[#1875F0] hover:bg-[#1261C9] rounded-md">
              Run CSV Import
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

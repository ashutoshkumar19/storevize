import {
  ArrowLeftRight,
  Barcode,
  Car,
  CheckCircle2,
  Clock,
  CreditCard,
  Gift,
  Minus,
  PauseCircle,
  Play,
  Plus,
  QrCode,
  Receipt,
  Store as StoreIcon,
  Trash2,
  Wrench,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { Modal, SafeImage, SectionHeader } from '../../components/ui/Primitives';
import { apiRequest } from '../../lib/api';
import { formatMoney, roundMoney } from '../../../../shared/commerce-engine';
import type {
  Order,
  PosHeldCart,
  PosModuleId,
  PosRegisterSession,
  PosServiceOrder,
  Product,
  ProductVariant,
  Store,
  StoreIndustryConfig,
  TaxRule,
  Warehouse,
} from '../../../../shared/types';
import { useAppStore } from '../../store/useAppStore';

interface PosCustomerSummary {
  id: string;
  name: string;
  email: string;
  phone: string;
  group: string;
  loyaltyPoints: number;
  storeCredit: number;
}

interface PosCartLine {
  product: Product;
  variant?: ProductVariant;
  quantity: number;
  serialNumbers?: string[];
  notes?: string;
}

export function PosSection({ store }: { store: Store }) {
  const { pushToast } = useAppStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [sessions, setSessions] = useState<PosRegisterSession[]>([]);
  const [locations, setLocations] = useState<Warehouse[]>([]);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [heldCarts, setHeldCarts] = useState<PosHeldCart[]>([]);
  const [serviceOrders, setServiceOrders] = useState<PosServiceOrder[]>([]);
  const [customers, setCustomers] = useState<PosCustomerSummary[]>([]);
  const [taxRules, setTaxRules] = useState<TaxRule[]>([]);
  const [industryConfig, setIndustryConfig] = useState<StoreIndustryConfig | null>(null);

  const [posTab, setPosTab] = useState<'register' | 'service' | 'held'>('register');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [attrQuickFilter, setAttrQuickFilter] = useState<{ key: string; value: string } | null>(null);
  const [vehicleContext, setVehicleContext] = useState({ year: '', make: '', model: '', vin: '' });
  const [cart, setCart] = useState<PosCartLine[]>([]);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'pos_card' | 'pos_cash' | 'pos_upi' | 'pos_split'>('pos_card');
  const [cashTendered, setCashTendered] = useState('');
  const [depositMode, setDepositMode] = useState(false);
  const [depositAmount, setDepositAmount] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [giftReceiptMode, setGiftReceiptMode] = useState(false);
  const [orderNotes, setOrderNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Modals
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [variantModalProduct, setVariantModalProduct] = useState<Product | null>(null);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [exchangeOrderId, setExchangeOrderId] = useState('');
  const [exchangeReturnQty, setExchangeReturnQty] = useState<Record<string, number>>({});
  const [exchangeReplacementId, setExchangeReplacementId] = useState('');
  const [closeShiftOpen, setCloseShiftOpen] = useState(false);
  const [countedCashInput, setCountedCashInput] = useState('');

  // Service / Commission / Delivery Ticket form
  const [srvModalOpen, setSrvModalOpen] = useState(false);
  const [srvCustomerName, setSrvCustomerName] = useState('');
  const [srvPhone, setSrvPhone] = useState('');
  const [srvKind, setSrvKind] = useState<PosServiceOrder['kind']>('service_bay');
  const [srvDetailNote, setSrvDetailNote] = useState('');
  const [srvScheduledAt, setSrvScheduledAt] = useState('');
  const [srvEstimate, setSrvEstimate] = useState('120');
  const [srvDeposit, setSrvDeposit] = useState('40');

  const load = async () => {
    const res = await apiRequest<{
      sessions: PosRegisterSession[];
      posLocations: Warehouse[];
      products: Product[];
      recentPosOrders: Order[];
      heldCarts?: PosHeldCart[];
      serviceOrders?: PosServiceOrder[];
      customers?: PosCustomerSummary[];
      taxRules?: TaxRule[];
      industryConfig?: StoreIndustryConfig;
    }>(`/stores/${store.id}/commerce/pos/state`);
    setProducts(res.products);
    setSessions(res.sessions);
    setLocations(res.posLocations);
    setRecentOrders(res.recentPosOrders);
    setHeldCarts(res.heldCarts ?? []);
    setServiceOrders(res.serviceOrders ?? []);
    setCustomers(res.customers ?? []);
    setTaxRules(res.taxRules ?? []);
    if (res.industryConfig) setIndustryConfig(res.industryConfig);
  };

  useEffect(() => {
    load();
  }, [store.id]);

  const enabledModules = useMemo(
    () => new Set<PosModuleId>(industryConfig?.posProfile.enabledModules ?? ['variant_matrix', 'customer_loyalty', 'hold_cart', 'gift_receipt']),
    [industryConfig],
  );
  const hasModule = (m: PosModuleId) => enabledModules.has(m);

  const activeSession = sessions.find((s) => s.status === 'open');
  const maxDiscount = industryConfig?.posProfile.maxCashierDiscountPercent ?? 25;

  const isVehicleCompatible = (p: Product): boolean | null => {
    if (!vehicleContext.make && !vehicleContext.model && !vehicleContext.year) return null;
    const mk = vehicleContext.make.toLowerCase();
    const md = vehicleContext.model.toLowerCase();
    const yr = vehicleContext.year ? Number(vehicleContext.year) : undefined;
    if ((p.attributes?.make || '').toLowerCase() === 'universal') return true;
    if (p.compatibility?.length) {
      return p.compatibility.some(
        (c) =>
          (!mk || c.make.toLowerCase() === mk || c.make.toLowerCase() === 'universal') &&
          (!md || c.model.toLowerCase().includes(md)) &&
          (!yr || ((c.yearFrom === undefined || yr >= c.yearFrom) && (c.yearTo === undefined || yr <= c.yearTo))),
      );
    }
    return (!mk || (p.attributes?.make || '').toLowerCase() === mk) && (!md || (p.attributes?.model || '').toLowerCase().includes(md));
  };

  const filteredProducts = useMemo(() => {
    const q = barcodeInput.trim().toLowerCase();
    return products.filter((p) => {
      if (attrQuickFilter && (p.attributes?.[attrQuickFilter.key] || '').toLowerCase() !== attrQuickFilter.value.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      const attrVals = Object.values(p.attributes ?? {}).join(' ').toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        attrVals.includes(q)
      );
    });
  }, [products, barcodeInput, attrQuickFilter]);

  const addLineDirect = (prod: Product, variant?: ProductVariant) => {
    const availStock = variant ? variant.stock : prod.stock;
    if (prod.type === 'physical' && availStock <= 0) {
      pushToast('error', `${prod.title}${variant ? ` (${variant.title})` : ''} is out of stock.`);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === prod.id && (i.variant?.id || '') === (variant?.id || ''));
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { product: prod, variant, quantity: 1 }];
    });
  };

  const handleProductTap = (prod: Product) => {
    if (prod.variants.length > 0 && hasModule('variant_matrix')) {
      setVariantModalProduct(prod);
      return;
    }
    addLineDirect(prod, prod.variants[0]);
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = barcodeInput.trim().toLowerCase();
    if (!q) return;
    // Also check variant barcodes / SKUs
    for (const p of products) {
      const matchedVar = p.variants.find((v) => v.barcode.toLowerCase() === q || v.sku.toLowerCase() === q);
      if (matchedVar) {
        addLineDirect(p, matchedVar);
        setBarcodeInput('');
        return;
      }
    }
    const found = products.find(
      (p) =>
        p.barcode.toLowerCase() === q ||
        p.sku.toLowerCase() === q ||
        (p.attributes?.isbn || '').toLowerCase() === q ||
        (p.attributes?.oem_part_number || '').toLowerCase() === q ||
        p.title.toLowerCase().includes(q),
    );
    if (!found) {
      pushToast('error', `No catalog item matched "${barcodeInput}".`);
      return;
    }
    handleProductTap(found);
    setBarcodeInput('');
  };

  const subtotal = roundMoney(cart.reduce((s, i) => s + (i.variant?.price ?? i.product.price) * i.quantity, 0));
  const discountAmt = roundMoney(subtotal * (discountPercent / 100));
  const taxableBase = roundMoney(Math.max(0, subtotal - discountAmt));
  const activeTaxRule = taxRules.find((r) => r.country === store.country || r.country === '*') ?? taxRules[0];
  const taxAmt =
    industryConfig?.posProfile.enableTaxCalculation !== false && activeTaxRule && activeTaxRule.ratePercent > 0
      ? store.taxInclusivePricing
        ? roundMoney(taxableBase - taxableBase / (1 + activeTaxRule.ratePercent / 100))
        : roundMoney(taxableBase * (activeTaxRule.ratePercent / 100))
      : 0;
  const total = store.taxInclusivePricing ? taxableBase : roundMoney(taxableBase + taxAmt);

  const completeSale = async () => {
    if (cart.length === 0) return;
    setSubmitting(true);
    try {
      const attachedCust = customers.find((c) => c.id === selectedCustomerId);
      const res = await apiRequest<{ order: Order }>(`/stores/${store.id}/commerce/pos/checkout`, {
        method: 'POST',
        body: JSON.stringify({
          items: cart.map((c) => ({
            productId: c.product.id,
            variantId: c.variant?.id,
            quantity: c.quantity,
            serialNumbers: c.serialNumbers,
            notes: c.notes,
          })),
          discountPercent,
          paymentMethod,
          cashTendered: paymentMethod === 'pos_split' ? Number(cashTendered) || total / 2 : undefined,
          depositAmount: depositMode && depositAmount ? Number(depositAmount) : undefined,
          customerId: attachedCust?.id,
          customerName: attachedCust?.name || customerName.trim() || 'Walk-in Customer',
          customerEmail: attachedCust?.email,
          warehouseId: activeSession?.warehouseId || locations[0]?.id,
          notes: orderNotes.trim() || undefined,
          context:
            vehicleContext.make || vehicleContext.vin
              ? {
                  ...(vehicleContext.year ? { VehicleYear: vehicleContext.year } : {}),
                  ...(vehicleContext.make ? { VehicleMake: vehicleContext.make } : {}),
                  ...(vehicleContext.model ? { VehicleModel: vehicleContext.model } : {}),
                  ...(vehicleContext.vin ? { VIN: vehicleContext.vin } : {}),
                }
              : undefined,
        }),
      });
      setReceiptOrder(res.order);
      setCart([]);
      setDiscountPercent(0);
      setCustomerName('');
      setSelectedCustomerId('');
      setOrderNotes('');
      setDepositMode(false);
      setDepositAmount('');
      pushToast('success', `POS sale ${res.order.orderNumber} synced to inventory & ledger.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'POS checkout failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleHoldCart = async () => {
    if (cart.length === 0) return;
    try {
      await apiRequest(`/stores/${store.id}/commerce/pos/carts/hold`, {
        method: 'POST',
        body: JSON.stringify({
          label: customerName.trim() || (vehicleContext.make ? `${vehicleContext.make} ${vehicleContext.model}` : undefined),
          warehouseId: activeSession?.warehouseId || locations[0]?.id,
          customerId: selectedCustomerId || undefined,
          customerName: customerName.trim() || undefined,
          discountPercent,
          items: cart.map((c) => ({
            productId: c.product.id,
            variantId: c.variant?.id,
            title: c.variant ? `${c.product.title} — ${c.variant.title}` : c.product.title,
            sku: c.variant?.sku || c.product.sku,
            unitPrice: c.variant?.price ?? c.product.price,
            quantity: c.quantity,
            serialNumbers: c.serialNumbers,
            notes: c.notes,
          })),
        }),
      });
      setCart([]);
      pushToast('info', 'Basket parked in Held Carts.');
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to hold cart.');
    }
  };

  const resumeHeldCart = async (hc: PosHeldCart) => {
    const restored: PosCartLine[] = [];
    for (const item of hc.items) {
      const prod = products.find((p) => p.id === item.productId);
      if (!prod) continue;
      const variant = item.variantId ? prod.variants.find((v) => v.id === item.variantId) : undefined;
      restored.push({ product: prod, variant, quantity: item.quantity, serialNumbers: item.serialNumbers, notes: item.notes });
    }
    setCart(restored);
    setDiscountPercent(hc.discountPercent || 0);
    if (hc.customerId) setSelectedCustomerId(hc.customerId);
    if (hc.customerName) setCustomerName(hc.customerName);
    await apiRequest(`/stores/${store.id}/commerce/pos/carts/held/${hc.id}`, { method: 'DELETE' });
    setPosTab('register');
    await load();
  };

  const toggleRegister = async () => {
    if (activeSession) {
      setCountedCashInput(String(roundMoney(activeSession.openingFloat + activeSession.cashSales - (activeSession.refundsTotal ?? 0))));
      setCloseShiftOpen(true);
      return;
    }
    try {
      await apiRequest(`/stores/${store.id}/commerce/pos/sessions`, {
        method: 'POST',
        body: JSON.stringify({ action: 'open', warehouseId: locations[0]?.id, openingFloat: 300 }),
      });
      pushToast('success', `Cash register opened with ${formatMoney(300, store.defaultCurrency)} float.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to open register.');
    }
  };

  const quickAttrKey = industryConfig?.posProfile.quickFilterAttributes?.[0];
  const quickAttrValues = useMemo(() => {
    if (!quickAttrKey) return [];
    const vals = new Set<string>();
    for (const p of products) {
      const v = p.attributes?.[quickAttrKey];
      if (v) vals.add(v);
    }
    return Array.from(vals).slice(0, 6);
  }, [products, quickAttrKey]);

  const showServiceWorkspace = hasModule('service_bay') || hasModule('custom_commission') || hasModule('delivery_scheduling');

  return (
    <div className="space-y-5">
      <SectionHeader
        title={`${industryConfig?.industryName || 'Retail'} POS Terminal`}
        description="Industry-adaptive point-of-sale workstation with variant matrix, live tax, hold/resume, exchanges, and atomic warehouse sync."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {activeSession && (
              <span className="text-xs font-mono-tabular text-slate-600 dark:text-slate-400">
                Open · Cash {formatMoney(activeSession.cashSales, store.defaultCurrency)} · Card/UPI {formatMoney(activeSession.cardSales, store.defaultCurrency)}
              </span>
            )}
            {hasModule('fast_exchange') && recentOrders.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setExchangeOrderId(recentOrders[0].id);
                  setExchangeReturnQty({});
                  setExchangeOpen(true);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                Exchange / Return
              </button>
            )}
            <button
              type="button"
              onClick={toggleRegister}
              className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md whitespace-nowrap"
            >
              {activeSession ? 'Close & Reconcile Shift' : 'Open Register Shift'}
            </button>
          </div>
        }
      />

      {/* POS Workspace Mode Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg w-fit text-xs font-medium">
        <button
          type="button"
          onClick={() => setPosTab('register')}
          className={`px-3 py-1.5 rounded-md ${posTab === 'register' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
        >
          Active Register
        </button>
        {hasModule('hold_cart') && (
          <button
            type="button"
            onClick={() => setPosTab('held')}
            className={`px-3 py-1.5 rounded-md ${posTab === 'held' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
          >
            Held Carts ({heldCarts.length})
          </button>
        )}
        {showServiceWorkspace && (
          <button
            type="button"
            onClick={() => setPosTab('service')}
            className={`px-3 py-1.5 rounded-md ${posTab === 'service' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
          >
            {hasModule('service_bay')
              ? `Service Bay & Work Orders (${serviceOrders.length})`
              : hasModule('delivery_scheduling')
                ? `Deliveries & Assembly (${serviceOrders.length})`
                : `Custom Commissions (${serviceOrders.length})`}
          </button>
        )}
      </div>

      {posTab === 'held' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {heldCarts.map((hc) => (
            <div key={hc.id} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">{hc.label}</span>
                <span className="text-[11px] font-mono-tabular text-slate-400">{hc.items.reduce((s, i) => s + i.quantity, 0)} items</span>
              </div>
              <p className="text-xs text-slate-500">Cashier: {hc.cashierName}</p>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => resumeHeldCart(hc)}
                  className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded"
                >
                  <Play className="w-3 h-3" /> Resume
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/stores/${store.id}/commerce/pos/carts/held/${hc.id}`, { method: 'DELETE' });
                    await load();
                  }}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded text-rose-500"
                >
                  Discard
                </button>
              </div>
            </div>
          ))}
          {heldCarts.length === 0 && <p className="text-xs text-slate-500 col-span-3 py-8 text-center">No parked baskets.</p>}
        </div>
      )}

      {posTab === 'service' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Wrench className="w-4 h-4 text-blue-600" />
              Active Service / Commission / Delivery Queue
            </h3>
            <button
              type="button"
              onClick={() => setSrvModalOpen(true)}
              className="px-3 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded-md"
            >
              + New Intake Ticket
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {serviceOrders.map((so) => (
              <div key={so.id} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tabular font-bold text-blue-600">{so.ticketNumber}</span>
                  <span className="capitalize px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-medium">{so.status.replace('_', ' ')}</span>
                </div>
                <p className="font-semibold text-sm">{so.customerName}</p>
                {Object.entries(so.intakeDetails).map(([k, v]) => (
                  <p key={k} className="text-slate-500">{k}: {v}</p>
                ))}
                {so.scheduledAt && (
                  <p className="text-slate-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {so.scheduledAt}
                  </p>
                )}
                <div className="flex items-center gap-1.5 pt-2">
                  {(['in_progress', 'ready', 'completed'] as const).map((nextSt) => (
                    <button
                      key={nextSt}
                      type="button"
                      disabled={so.status === nextSt}
                      onClick={async () => {
                        await apiRequest(`/stores/${store.id}/commerce/pos/service-orders/${so.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: nextSt }),
                        });
                        await load();
                      }}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40 capitalize"
                    >
                      {nextSt.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {serviceOrders.length === 0 && <p className="text-xs text-slate-500 col-span-3 py-8 text-center">No service or commission tickets open.</p>}
          </div>
        </div>
      )}

      {posTab === 'register' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Industry Bar + Scanner + Product Grid */}
          <div className="lg:col-span-7 space-y-4">
            {/* Automotive Vehicle Fitment Bar */}
            {hasModule('vehicle_fitment') && (
              <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
                <div className="text-xs font-semibold flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                  <Car className="w-4 h-4 text-blue-600" />
                  Vehicle Fitment &amp; VIN Lookup
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <input
                    placeholder="Year (2022)"
                    value={vehicleContext.year}
                    onChange={(e) => setVehicleContext({ ...vehicleContext, year: e.target.value })}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                  <input
                    placeholder="Make (Honda)"
                    value={vehicleContext.make}
                    onChange={(e) => setVehicleContext({ ...vehicleContext, make: e.target.value })}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                  <input
                    placeholder="Model (Civic)"
                    value={vehicleContext.model}
                    onChange={(e) => setVehicleContext({ ...vehicleContext, model: e.target.value })}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                  <input
                    placeholder="VIN (Optional)"
                    value={vehicleContext.vin}
                    onChange={(e) => setVehicleContext({ ...vehicleContext, vin: e.target.value })}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono-tabular"
                  />
                </div>
              </div>
            )}

            <form onSubmit={handleBarcodeSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <Barcode className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder={
                    hasModule('isbn_lookup')
                      ? 'Scan ISBN-13, barcode, SKU, or search author/title...'
                      : hasModule('vehicle_fitment')
                        ? 'Scan OEM part #, barcode, SKU, or search title...'
                        : 'Scan barcode, enter SKU, or search title...'
                  }
                  aria-label="Scan barcode or SKU"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <button type="submit" className="px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap">
                Add Item
              </button>
            </form>

            {quickAttrKey && quickAttrValues.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setAttrQuickFilter(null)}
                  className={`px-2.5 py-1 rounded border ${!attrQuickFilter ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
                >
                  All
                </button>
                {quickAttrValues.map((val) => {
                  const active = attrQuickFilter?.value === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAttrQuickFilter(active ? null : { key: quickAttrKey, value: val })}
                      className={`px-2.5 py-1 rounded border ${active ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {filteredProducts.map((p) => {
                const fits = isVehicleCompatible(p);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleProductTap(p)}
                    className={`text-left bg-white dark:bg-slate-900 border rounded-lg overflow-hidden transition-colors ${
                      fits === true
                        ? 'border-emerald-500 ring-1 ring-emerald-500/30'
                        : fits === false
                          ? 'border-slate-200 dark:border-slate-800 opacity-55'
                          : 'border-slate-200 dark:border-slate-800 hover:border-blue-500'
                    }`}
                  >
                    <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-800 overflow-hidden relative">
                      <SafeImage src={p.images[0]} alt={p.title} className="w-full h-full object-cover" />
                      {fits === true && (
                        <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-600 text-white rounded">
                          <CheckCircle2 className="w-2.5 h-2.5" /> Fits
                        </span>
                      )}
                      {p.variants.length > 0 && (
                        <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 text-[10px] font-semibold bg-black/70 text-white rounded">
                          {p.variants.length} variants
                        </span>
                      )}
                    </div>
                    <div className="p-3">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-1">{p.title}</p>
                      <div className="mt-1 flex items-center justify-between text-xs">
                        <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                          {formatMoney(p.price, store.defaultCurrency)}
                        </span>
                        <span className="font-mono-tabular text-slate-500">{p.stock} in stock</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Active Register Cart & Tender */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="font-display text-sm font-semibold flex items-center gap-2">
                <StoreIcon className="w-4 h-4 text-blue-600" />
                Current Register Basket
              </h2>
              <div className="flex items-center gap-2">
                {hasModule('hold_cart') && cart.length > 0 && (
                  <button
                    type="button"
                    onClick={handleHoldCart}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50"
                  >
                    <PauseCircle className="w-3 h-3" /> Hold
                  </button>
                )}
                <span className="text-xs font-mono-tabular text-slate-500">{cart.reduce((s, c) => s + c.quantity, 0)} items</span>
              </div>
            </div>

            {hasModule('customer_loyalty') && customers.length > 0 ? (
              <div className="space-y-1.5">
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
                >
                  <option value="">Walk-in Customer (No Loyalty Profile)</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.loyaltyPoints} pts · {c.group.toUpperCase()})
                    </option>
                  ))}
                </select>
                {!selectedCustomerId && (
                  <input
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Walk-in Customer Name (Optional)"
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
                  />
                )}
              </div>
            ) : (
              <input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Walk-in Customer Name (Optional)"
                className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
              />
            )}

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {cart.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">Tap a product or scan a barcode to start a sale.</p>
              ) : (
                cart.map((line, lineIdx) => (
                  <div key={`${line.product.id}-${line.variant?.id || 'base'}`} className="py-2 border-b border-slate-100 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                          {line.product.title}
                          {line.variant ? ` — ${line.variant.title}` : ''}
                        </p>
                        <p className="text-xs font-mono-tabular text-slate-500">
                          {formatMoney(line.variant?.price ?? line.product.price, store.defaultCurrency)} each · {line.variant?.sku || line.product.sku}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev
                                .map((x, idx) => (idx === lineIdx ? { ...x, quantity: x.quantity - 1 } : x))
                                .filter((x) => x.quantity > 0),
                            )
                          }
                          className="p-1 border border-slate-300 dark:border-slate-700 rounded"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center font-mono-tabular text-xs">{line.quantity}</span>
                        <button
                          type="button"
                          onClick={() => addLineDirect(line.product, line.variant)}
                          className="p-1 border border-slate-300 dark:border-slate-700 rounded"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setCart((prev) => prev.filter((_, idx) => idx !== lineIdx))}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {hasModule('serial_imei_capture') && (
                      <input
                        value={(line.serialNumbers ?? []).join(', ')}
                        onChange={(e) => {
                          const sns = e.target.value.split(',').map((s) => s.trim()).filter(Boolean);
                          setCart((prev) => prev.map((x, idx) => (idx === lineIdx ? { ...x, serialNumbers: sns } : x)));
                        }}
                        placeholder={`Enter ${industryConfig?.inventoryProfile.serialLabel || 'Serial / IMEI / VIN'} (comma-sep)`}
                        className="w-full px-2 py-1 text-[11px] font-mono-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded"
                      />
                    )}
                    {hasModule('custom_commission') && (
                      <input
                        value={line.notes || ''}
                        onChange={(e) =>
                          setCart((prev) => prev.map((x, idx) => (idx === lineIdx ? { ...x, notes: e.target.value } : x)))
                        }
                        placeholder="Engraving / customization / alteration note..."
                        className="w-full px-2 py-1 text-[11px] bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded"
                      />
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="pos-disc" className="text-slate-600 dark:text-slate-400">
                  POS Discount % (Max {maxDiscount}%)
                </label>
                <input
                  id="pos-disc"
                  type="number"
                  min="0"
                  max={maxDiscount}
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(Math.min(maxDiscount, Math.max(0, Number(e.target.value) || 0)))}
                  className="w-20 px-2 py-1 text-right font-mono-tabular bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                />
              </div>

              {hasModule('deposit_layaway') && (
                <div className="p-2.5 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-2">
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="font-medium">Collect Split Deposit / Layaway</span>
                    <input type="checkbox" checked={depositMode} onChange={(e) => setDepositMode(e.target.checked)} />
                  </label>
                  {depositMode && (
                    <input
                      type="number"
                      step="0.01"
                      value={depositAmount}
                      onChange={(e) => setDepositAmount(e.target.value)}
                      placeholder={`Deposit now (e.g., ${(total * 0.3).toFixed(2)})`}
                      className="w-full px-2 py-1 font-mono-tabular bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  )}
                </div>
              )}

              <div className="grid grid-cols-4 gap-1.5 text-xs">
                {[
                  { id: 'pos_card', label: 'Card' },
                  { id: 'pos_cash', label: 'Cash' },
                  { id: 'pos_upi', label: 'UPI / QR' },
                  { id: 'pos_split', label: 'Split' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id as typeof paymentMethod)}
                    className={`py-2 rounded-md border font-medium ${
                      paymentMethod === m.id
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {paymentMethod === 'pos_upi' && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center gap-3 text-xs">
                  <div className="w-11 h-11 rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                    <QrCode className="w-6 h-6 text-[#5F259F] dark:text-[#00BAF2]" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white">PhonePe / Paytm / BHIM UPI QR</p>
                    <p className="text-slate-500 truncate">
                      Scan to pay {formatMoney(total, store.defaultCurrency)} · VPA{' '}
                      <span className="font-mono-tabular">{store.slug.replace(/[^a-z0-9]/g, '').slice(0, 12)}@ybl</span>
                    </p>
                  </div>
                </div>
              )}

              {paymentMethod === 'pos_split' && (
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="pos-split-cash" className="text-slate-500">Cash Portion ({store.defaultCurrency})</label>
                  <input
                    id="pos-split-cash"
                    type="number"
                    step="0.01"
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value)}
                    placeholder={(total / 2).toFixed(2)}
                    className="w-28 px-2 py-1 text-right font-mono-tabular bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>
              )}

              {hasModule('gift_receipt') && (
                <label className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                  <span className="flex items-center gap-1.5"><Gift className="w-3.5 h-3.5" /> Gift Receipt (hide prices)</span>
                  <input type="checkbox" checked={giftReceiptMode} onChange={(e) => setGiftReceiptMode(e.target.checked)} />
                </label>
              )}

              <div className="space-y-1 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex justify-between text-slate-500"><span>Subtotal</span><span className="font-mono-tabular">{formatMoney(subtotal, store.defaultCurrency)}</span></div>
                {discountAmt > 0 && <div className="flex justify-between text-emerald-600"><span>Discount ({discountPercent}%)</span><span className="font-mono-tabular">-{formatMoney(discountAmt, store.defaultCurrency)}</span></div>}
                {taxAmt > 0 && (
                  <div className="flex justify-between text-slate-500">
                    <span>Tax / GST ({activeTaxRule?.name || 'Tax'})</span>
                    <span className="font-mono-tabular">{formatMoney(taxAmt, store.defaultCurrency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold text-slate-900 dark:text-white pt-1">
                  <span>Total Due</span>
                  <span className="font-mono-tabular">{formatMoney(total, store.defaultCurrency)}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={cart.length === 0 || submitting}
                onClick={completeSale}
                className="w-full py-2.5 px-4 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <CreditCard className="w-4 h-4" />
                {submitting
                  ? 'Processing Sale...'
                  : depositMode && depositAmount
                    ? `Collect Deposit ${formatMoney(Number(depositAmount), store.defaultCurrency)}`
                    : `Charge ${formatMoney(total, store.defaultCurrency)}`}
              </button>
            </div>

            {recentOrders.length > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-500 mb-2">Recent POS Receipts</p>
                <div className="space-y-1.5">
                  {recentOrders.slice(0, 4).map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setReceiptOrder(o)}
                      className="w-full flex items-center justify-between text-xs py-1.5 px-2 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <span className="font-mono-tabular font-medium text-slate-800 dark:text-slate-200">{o.orderNumber} · {o.customerName}</span>
                      <span className="font-mono-tabular text-slate-600 dark:text-slate-400">{formatMoney(o.total, o.currency)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Variant Matrix Modal */}
      <Modal
        open={Boolean(variantModalProduct)}
        title={variantModalProduct ? `Select Variant — ${variantModalProduct.title}` : 'Select Variant'}
        onClose={() => setVariantModalProduct(null)}
      >
        {variantModalProduct && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {variantModalProduct.variants.map((v) => (
              <button
                key={v.id}
                type="button"
                disabled={variantModalProduct.type === 'physical' && v.stock <= 0}
                onClick={() => {
                  addLineDirect(variantModalProduct, v);
                  setVariantModalProduct(null);
                }}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-500 text-left disabled:opacity-45"
              >
                <div className="text-xs font-semibold">{v.title}</div>
                <div className="text-[11px] font-mono-tabular text-slate-500 mt-0.5">{v.sku}</div>
                <div className="flex items-center justify-between mt-1.5 text-xs font-mono-tabular">
                  <span className="font-bold">{formatMoney(v.price, store.defaultCurrency)}</span>
                  <span className={v.stock > 0 ? 'text-emerald-600' : 'text-rose-500'}>{v.stock} left</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </Modal>

      {/* In-Store Exchange & Return Modal */}
      <Modal open={exchangeOpen} title="POS In-Store Exchange & Return" onClose={() => setExchangeOpen(false)}>
        <div className="space-y-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Original POS Receipt</label>
            <select
              value={exchangeOrderId}
              onChange={(e) => {
                setExchangeOrderId(e.target.value);
                setExchangeReturnQty({});
              }}
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            >
              {recentOrders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.orderNumber} — {o.customerName} ({formatMoney(o.total, o.currency)})
                </option>
              ))}
            </select>
          </div>
          {(() => {
            const orig = recentOrders.find((o) => o.id === exchangeOrderId);
            if (!orig) return null;
            return (
              <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-2">
                <p className="font-semibold">Items to Return / Restock:</p>
                {orig.items.map((it) => {
                  const key = `${it.productId}:${it.variantId || ''}`;
                  const qty = exchangeReturnQty[key] || 0;
                  return (
                    <div key={key} className="flex items-center justify-between">
                      <span>{it.title} ({it.quantity} bought)</span>
                      <input
                        type="number"
                        min={0}
                        max={it.quantity}
                        value={qty}
                        onChange={(e) => setExchangeReturnQty({ ...exchangeReturnQty, [key]: Number(e.target.value) || 0 })}
                        className="w-16 px-2 py-1 border border-slate-300 dark:border-slate-700 rounded text-right font-mono-tabular"
                      />
                    </div>
                  );
                })}
              </div>
            );
          })()}
          <div>
            <label className="block font-medium mb-1">Replacement Item (Optional for Exchange)</label>
            <select
              value={exchangeReplacementId}
              onChange={(e) => setExchangeReplacementId(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            >
              <option value="">Refund Only (No Replacement)</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({formatMoney(p.price, store.defaultCurrency)})
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setExchangeOpen(false)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                const orig = recentOrders.find((o) => o.id === exchangeOrderId);
                if (!orig) return;
                const returnItems = orig.items
                  .map((it) => ({
                    productId: it.productId,
                    variantId: it.variantId,
                    quantity: exchangeReturnQty[`${it.productId}:${it.variantId || ''}`] || 0,
                  }))
                  .filter((x) => x.quantity > 0);
                if (returnItems.length === 0) {
                  pushToast('error', 'Select at least one item quantity to return.');
                  return;
                }
                const res = await apiRequest<{ netDifference: number }>(`/stores/${store.id}/commerce/pos/exchange`, {
                  method: 'POST',
                  body: JSON.stringify({
                    originalOrderId: orig.id,
                    returnItems,
                    replacementItems: exchangeReplacementId ? [{ productId: exchangeReplacementId, quantity: 1 }] : [],
                    warehouseId: activeSession?.warehouseId || locations[0]?.id,
                  }),
                });
                pushToast(
                  'success',
                  res.netDifference < 0
                    ? `Returned & restocked. Refund ${formatMoney(Math.abs(res.netDifference), store.defaultCurrency)}`
                    : `Exchange settled. Balance ${formatMoney(res.netDifference, store.defaultCurrency)}`,
                );
                setExchangeOpen(false);
                await load();
              }}
              className="px-4 py-1.5 rounded bg-blue-600 text-white font-semibold"
            >
              Complete Exchange / Refund
            </button>
          </div>
        </div>
      </Modal>

      {/* Service / Commission / Delivery Ticket Modal */}
      <Modal open={srvModalOpen} title="New Service / Commission / Delivery Intake" onClose={() => setSrvModalOpen(false)}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiRequest(`/stores/${store.id}/commerce/pos/service-orders`, {
              method: 'POST',
              body: JSON.stringify({
                customerName: srvCustomerName,
                customerPhone: srvPhone || undefined,
                kind: srvKind,
                scheduledAt: srvScheduledAt || undefined,
                intakeDetails: {
                  ...(srvDetailNote ? { Notes: srvDetailNote } : {}),
                  ...(vehicleContext.make ? { Vehicle: `${vehicleContext.year} ${vehicleContext.make} ${vehicleContext.model}` } : {}),
                },
                items: [{ title: `${srvKind.replace('_', ' ')} intake`, quantity: 1, unitPrice: Number(srvEstimate) || 0 }],
                depositPaid: Number(srvDeposit) || 0,
              }),
            });
            setSrvModalOpen(false);
            setSrvCustomerName('');
            setSrvDetailNote('');
            pushToast('success', 'Service / intake ticket created.');
            await load();
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              value={srvCustomerName}
              onChange={(e) => setSrvCustomerName(e.target.value)}
              placeholder="Customer Name"
              className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
            />
            <input
              value={srvPhone}
              onChange={(e) => setSrvPhone(e.target.value)}
              placeholder="Phone Number"
              className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={srvKind}
              onChange={(e) => setSrvKind(e.target.value as PosServiceOrder['kind'])}
              className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
            >
              <option value="service_bay">Automotive / Tech Service Bay</option>
              <option value="alteration">Apparel Alteration</option>
              <option value="custom_commission">Artisan / Jewelry Commission</option>
              <option value="assembly_delivery">Furniture Delivery &amp; Assembly</option>
            </select>
            <input
              type="date"
              value={srvScheduledAt}
              onChange={(e) => setSrvScheduledAt(e.target.value)}
              className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
            />
          </div>
          <textarea
            rows={2}
            value={srvDetailNote}
            onChange={(e) => setSrvDetailNote(e.target.value)}
            placeholder="Job scope, measurements, VIN, or delivery instructions..."
            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block mb-1">Estimate ({store.defaultCurrency})</label>
              <input type="number" value={srvEstimate} onChange={(e) => setSrvEstimate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono-tabular" />
            </div>
            <div>
              <label className="block mb-1">Deposit Paid</label>
              <input type="number" value={srvDeposit} onChange={(e) => setSrvDeposit(e.target.value)} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono-tabular" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSrvModalOpen(false)} className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded">Cancel</button>
            <button type="submit" className="px-4 py-1.5 bg-blue-600 text-white font-semibold rounded">Create Ticket</button>
          </div>
        </form>
      </Modal>

      {/* Register Shift Close Reconciliation Modal */}
      <Modal open={closeShiftOpen} title="Close & Reconcile POS Shift" onClose={() => setCloseShiftOpen(false)} maxWidth="max-w-sm">
        {activeSession && (
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1 font-mono-tabular">
              <div className="flex justify-between"><span>Opening Float</span><span>{formatMoney(activeSession.openingFloat, store.defaultCurrency)}</span></div>
              <div className="flex justify-between"><span>Cash Sales</span><span>{formatMoney(activeSession.cashSales, store.defaultCurrency)}</span></div>
              <div className="flex justify-between"><span>Card / UPI Sales</span><span>{formatMoney(activeSession.cardSales, store.defaultCurrency)}</span></div>
              <div className="flex justify-between"><span>Tax Collected</span><span>{formatMoney(activeSession.taxCollected ?? 0, store.defaultCurrency)}</span></div>
            </div>
            <div>
              <label className="block font-medium mb-1">Counted Drawer Cash ({store.defaultCurrency})</label>
              <input
                type="number"
                step="0.01"
                value={countedCashInput}
                onChange={(e) => setCountedCashInput(e.target.value)}
                className="w-full px-3 py-2 font-mono-tabular border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCloseShiftOpen(false)} className="px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded">Cancel</button>
              <button
                type="button"
                onClick={async () => {
                  const res = await apiRequest<{ session: PosRegisterSession }>(`/stores/${store.id}/commerce/pos/sessions`, {
                    method: 'POST',
                    body: JSON.stringify({
                      action: 'close',
                      sessionId: activeSession.id,
                      countedCash: Number(countedCashInput) || 0,
                    }),
                  });
                  setCloseShiftOpen(false);
                  pushToast(
                    'success',
                    `Shift closed. Cash variance: ${formatMoney(res.session.cashVariance ?? 0, store.defaultCurrency)}`,
                  );
                  await load();
                }}
                className="px-4 py-1.5 bg-blue-600 text-white font-semibold rounded"
              >
                Close Register
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Thermal Receipt Modal */}
      <Modal open={Boolean(receiptOrder)} title={giftReceiptMode ? 'POS Gift Receipt' : 'POS Thermal Receipt'} onClose={() => setReceiptOrder(null)} maxWidth="max-w-sm">
        {receiptOrder && (
          <div className="font-mono-tabular text-xs space-y-3">
            <div className="text-center border-b border-dashed border-slate-300 dark:border-slate-700 pb-3">
              <p className="font-bold text-sm">{store.name}</p>
              <p className="text-slate-500">{store.address}</p>
              <p className="text-slate-500 mt-1">Receipt {receiptOrder.orderNumber}</p>
            </div>
            <div className="space-y-1">
              {receiptOrder.items.map((it, i) => (
                <div key={i} className="flex justify-between">
                  <span>{it.quantity}x {it.title.slice(0, 22)}</span>
                  <span>{giftReceiptMode ? 'GIFT' : formatMoney(it.lineTotal, receiptOrder.currency)}</span>
                </div>
              ))}
            </div>
            {!giftReceiptMode && (
              <div className="border-t border-dashed border-slate-300 dark:border-slate-700 pt-2 space-y-1">
                {receiptOrder.taxTotal > 0 && (
                  <div className="flex justify-between text-slate-500">
                    <span>TAX / GST</span>
                    <span>{formatMoney(receiptOrder.taxTotal, receiptOrder.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm">
                  <span>{receiptOrder.paymentStatus === 'authorized' ? 'DEPOSIT' : 'PAID'} ({receiptOrder.paymentProvider.replace('pos_', '').toUpperCase()})</span>
                  <span>{formatMoney(receiptOrder.total, receiptOrder.currency)}</span>
                </div>
              </div>
            )}
            {receiptOrder.notes && <p className="text-slate-500">{receiptOrder.notes}</p>}
            {industryConfig?.posProfile.receiptFooterTemplate && (
              <p className="text-center text-[11px] text-slate-500 pt-1">{industryConfig.posProfile.receiptFooterTemplate}</p>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full py-2 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded font-sans font-medium flex items-center justify-center gap-1.5"
            >
              <Receipt className="w-3.5 h-3.5" />
              Print Receipt
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}

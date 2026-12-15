import { Barcode, CreditCard, Minus, Plus, QrCode, Receipt, Store as StoreIcon, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Modal, SafeImage, SectionHeader } from '../../components/ui/Primitives';
import { apiRequest } from '../../lib/api';
import { formatMoney, roundMoney } from '../../../../shared/commerce-engine';
import type { Order, PosRegisterSession, Product, Store, Warehouse } from '../../../../shared/types';
import { useAppStore } from '../../store/useAppStore';

export function PosSection({ store }: { store: Store }) {
  const { pushToast } = useAppStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [sessions, setSessions] = useState<PosRegisterSession[]>([]);
  const [locations, setLocations] = useState<Warehouse[]>([]);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [cart, setCart] = useState<{ product: Product; quantity: number }[]>([]);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'pos_card' | 'pos_cash' | 'pos_upi' | 'pos_split'>('pos_card');
  const [cashTendered, setCashTendered] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  const load = async () => {
    const res = await apiRequest<{
      sessions: PosRegisterSession[];
      posLocations: Warehouse[];
      products: Product[];
      recentPosOrders: Order[];
    }>(`/stores/${store.id}/commerce/pos/state`);
    setProducts(res.products);
    setSessions(res.sessions);
    setLocations(res.posLocations);
    setRecentOrders(res.recentPosOrders);
  };

  useEffect(() => {
    load();
  }, [store.id]);

  const activeSession = sessions.find((s) => s.status === 'open');

  const addItem = (prod: Product) => {
    if (prod.type === 'physical' && prod.stock <= 0) {
      pushToast('error', `${prod.title} is out of stock.`);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === prod.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { product: prod, quantity: 1 }];
    });
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = barcodeInput.trim().toLowerCase();
    if (!q) return;
    const found = products.find(
      (p) => p.barcode.toLowerCase() === q || p.sku.toLowerCase() === q || p.title.toLowerCase().includes(q),
    );
    if (!found) {
      pushToast('error', `No catalog item matched "${barcodeInput}".`);
      return;
    }
    addItem(found);
    setBarcodeInput('');
  };

  const subtotal = roundMoney(cart.reduce((s, i) => s + i.product.price * i.quantity, 0));
  const discountAmt = roundMoney(subtotal * (discountPercent / 100));
  const total = roundMoney(Math.max(0, subtotal - discountAmt));

  const completeSale = async () => {
    if (cart.length === 0) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<{ order: Order }>(`/stores/${store.id}/commerce/pos/checkout`, {
        method: 'POST',
        body: JSON.stringify({
          items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
          discountPercent,
          paymentMethod,
          cashTendered: paymentMethod === 'pos_split' ? Number(cashTendered) || total / 2 : undefined,
          customerName: customerName.trim() || 'Walk-in Customer',
          warehouseId: activeSession?.warehouseId || locations[0]?.id,
        }),
      });
      setReceiptOrder(res.order);
      setCart([]);
      setDiscountPercent(0);
      setCustomerName('');
      pushToast('success', `POS sale ${res.order.orderNumber} synced to inventory.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'POS checkout failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleRegister = async () => {
    try {
      await apiRequest(`/stores/${store.id}/commerce/pos/sessions`, {
        method: 'POST',
        body: JSON.stringify(
          activeSession
            ? { action: 'close', sessionId: activeSession.id }
            : { action: 'open', warehouseId: locations[0]?.id, openingFloat: 300 },
        ),
      });
      pushToast(
        'success',
        activeSession
          ? 'Cash register closed and reconciled.'
          : `Cash register opened with ${formatMoney(300, store.defaultCurrency)} float.`,
      );
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to update register.');
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Point of Sale (POS) Terminal"
        description="In-person checkout with barcode lookup, cash/card/split tender, cash drawer management, and live omnichannel inventory sync."
        actions={
          <div className="flex items-center gap-3">
            {activeSession && (
              <span className="text-xs font-mono-tabular text-slate-600 dark:text-slate-400">
                Register Open · Cash {formatMoney(activeSession.cashSales, store.defaultCurrency)} · Card {formatMoney(activeSession.cardSales, store.defaultCurrency)}
              </span>
            )}
            <button
              type="button"
              onClick={toggleRegister}
              className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md whitespace-nowrap"
            >
              {activeSession ? 'Close Register Shift' : 'Open Register Shift'}
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Scanner + Product Grid */}
        <div className="lg:col-span-7 space-y-4">
          <form onSubmit={handleBarcodeSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Barcode className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Scan barcode, enter SKU (e.g. AL-LMP-001), or search title..."
                aria-label="Scan barcode or SKU"
                className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg whitespace-nowrap">
              Add Item
            </button>
          </form>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {products.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => addItem(p)}
                className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 rounded-lg overflow-hidden transition-colors"
              >
                <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <SafeImage src={p.images[0]} alt={p.title} className="w-full h-full object-cover" />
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
            ))}
          </div>
        </div>

        {/* Right: Active Register Cart & Tender */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="font-display text-sm font-semibold flex items-center gap-2">
              <StoreIcon className="w-4 h-4 text-blue-600" />
              Current Register Basket
            </h2>
            <span className="text-xs font-mono-tabular text-slate-500">{cart.reduce((s, c) => s + c.quantity, 0)} items</span>
          </div>

          <input
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Walk-in Customer Name (Optional)"
            className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
          />

          <div className="space-y-2 max-h-60 overflow-y-auto">
            {cart.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-8">Tap a product or scan a barcode to start a sale.</p>
            ) : (
              cart.map((line) => (
                <div key={line.product.id} className="flex items-center justify-between gap-2 py-2 border-b border-slate-100 dark:border-slate-800">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900 dark:text-white truncate">{line.product.title}</p>
                    <p className="text-xs font-mono-tabular text-slate-500">{formatMoney(line.product.price, store.defaultCurrency)} each</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label={`Decrease ${line.product.title}`}
                      onClick={() =>
                        setCart((prev) =>
                          prev
                            .map((x) => (x.product.id === line.product.id ? { ...x, quantity: x.quantity - 1 } : x))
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
                      aria-label={`Increase ${line.product.title}`}
                      onClick={() => addItem(line.product)}
                      className="p-1 border border-slate-300 dark:border-slate-700 rounded"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${line.product.title}`}
                      onClick={() => setCart((prev) => prev.filter((x) => x.product.id !== line.product.id))}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="pos-disc" className="text-slate-600 dark:text-slate-400">POS Discount %</label>
              <input
                id="pos-disc"
                type="number"
                min="0"
                max="50"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(Math.min(50, Math.max(0, Number(e.target.value) || 0)))}
                className="w-20 px-2 py-1 text-right font-mono-tabular bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
              />
            </div>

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

            <div className="space-y-1 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex justify-between text-slate-500"><span>Subtotal</span><span className="font-mono-tabular">{formatMoney(subtotal, store.defaultCurrency)}</span></div>
              {discountAmt > 0 && <div className="flex justify-between text-emerald-600"><span>Discount ({discountPercent}%)</span><span className="font-mono-tabular">-{formatMoney(discountAmt, store.defaultCurrency)}</span></div>}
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
              {submitting ? 'Processing Sale...' : `Charge ${formatMoney(total, store.defaultCurrency)}`}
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

      <Modal open={Boolean(receiptOrder)} title="POS Thermal Receipt" onClose={() => setReceiptOrder(null)} maxWidth="max-w-sm">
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
                  <span>{formatMoney(it.lineTotal, receiptOrder.currency)}</span>
                </div>
              ))}
            </div>
            <div className="border-t border-dashed border-slate-300 dark:border-slate-700 pt-2 flex justify-between font-bold text-sm">
              <span>PAID ({receiptOrder.paymentProvider.replace('pos_', '').toUpperCase()})</span>
              <span>{formatMoney(receiptOrder.total, receiptOrder.currency)}</span>
            </div>
            {receiptOrder.notes && <p className="text-slate-500">{receiptOrder.notes}</p>}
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

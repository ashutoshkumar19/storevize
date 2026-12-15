import { Download, FileText, Plus, Printer, RotateCcw, Search, Trash2, Truck } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { EmptyState, Modal, SectionHeader, StatusText } from '../../components/ui/Primitives';
import { apiRequest } from '../../lib/api';
import { ALLOWED_ORDER_TRANSITIONS, formatMoney } from '../../../../shared/commerce-engine';
import type { Order, OrderStatus, Product, ReturnRma, Store } from '../../../../shared/types';
import { useAppStore } from '../../store/useAppStore';

export function OrdersReturnsSection({ store }: { store: Store }) {
  const { pushToast } = useAppStore();
  const [tab, setTab] = useState<'orders' | 'returns'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [returns, setReturns] = useState<ReturnRma[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [trackingInput, setTrackingInput] = useState('');
  const [carrierInput, setCarrierInput] = useState('Shiprocket / BlueDart');
  const [refundInput, setRefundInput] = useState('');
  const [refundToCredit, setRefundToCredit] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

  // Manual Order Modal state
  const [manualModal, setManualModal] = useState(false);
  const [moName, setMoName] = useState('');
  const [moEmail, setMoEmail] = useState('');
  const [moCurrency, setMoCurrency] = useState(store.defaultCurrency);
  const [moProvider, setMoProvider] = useState<Order['paymentProvider']>('phonepe');
  const [moPaid, setMoPaid] = useState<'paid' | 'unpaid'>('paid');
  const [moNotes, setMoNotes] = useState('');
  const [moItems, setMoItems] = useState<{ productId: string; quantity: number }[]>([]);
  const [moSaving, setMoSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ search, status: statusFilter }).toString();
      const res = await apiRequest<{ orders: Order[]; returns: ReturnRma[] }>(`/stores/${store.id}/commerce/orders?${qs}`);
      setOrders(res.orders);
      setReturns(res.returns);
      if (selectedOrder) {
        const refreshed = res.orders.find((o) => o.id === selectedOrder.id);
        if (refreshed) setSelectedOrder(refreshed);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [store.id, search, statusFilter]);

  const openManualOrderModal = async () => {
    setManualModal(true);
    setMoCurrency(store.defaultCurrency);
    if (catalogProducts.length === 0) {
      try {
        const res = await apiRequest<{ products: Product[] }>(`/stores/${store.id}/catalog/products`);
        setCatalogProducts(res.products);
        if (res.products[0] && moItems.length === 0) {
          setMoItems([{ productId: res.products[0].id, quantity: 1 }]);
        }
      } catch {
        // non-blocking
      }
    } else if (moItems.length === 0 && catalogProducts[0]) {
      setMoItems([{ productId: catalogProducts[0].id, quantity: 1 }]);
    }
  };

  const createManualOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (moItems.length === 0) {
      pushToast('error', 'Add at least one line item.');
      return;
    }
    setMoSaving(true);
    try {
      const res = await apiRequest<{ order: Order }>(`/stores/${store.id}/commerce/orders`, {
        method: 'POST',
        body: JSON.stringify({
          customerName: moName,
          customerEmail: moEmail,
          currency: moCurrency,
          paymentProvider: moProvider,
          paymentStatus: moPaid,
          notes: moNotes,
          items: moItems,
        }),
      });
      pushToast('success', `Manual order ${res.order.orderNumber} created.`);
      setManualModal(false);
      setMoName('');
      setMoEmail('');
      setMoNotes('');
      setMoItems([]);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to create order.');
    } finally {
      setMoSaving(false);
    }
  };

  const exportOrdersCsv = () => {
    const header = [
      'OrderNumber',
      'Date',
      'Customer',
      'Email',
      'Channel',
      'Status',
      'PaymentStatus',
      'PaymentProvider',
      'PaymentReference',
      'Currency',
      'Total',
      'Refunded',
    ];
    const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = orders.map((o) =>
      [
        o.orderNumber,
        o.createdAt.slice(0, 10),
        o.customerName,
        o.customerEmail,
        o.channel,
        o.status,
        o.paymentStatus,
        o.paymentProvider,
        o.paymentReference || '',
        o.currency,
        o.total.toFixed(2),
        o.refundedTotal.toFixed(2),
      ]
        .map(escape)
        .join(','),
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${store.slug}-orders.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', `Exported ${orders.length} orders to CSV.`);
  };

  const updateOrderStatus = async (order: Order, nextStatus: OrderStatus) => {
    try {
      await apiRequest(`/stores/${store.id}/commerce/orders/${order.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      pushToast('success', `Order ${order.orderNumber} updated to ${nextStatus}.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Transition blocked.');
    }
  };

  const saveTracking = async () => {
    if (!selectedOrder || !trackingInput.trim()) return;
    try {
      await apiRequest(`/stores/${store.id}/commerce/orders/${selectedOrder.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ trackingNumber: trackingInput.trim(), carrier: carrierInput }),
      });
      pushToast('success', `Tracking saved for ${selectedOrder.orderNumber}.`);
      setTrackingInput('');
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to save tracking.');
    }
  };

  const processRefund = async () => {
    if (!selectedOrder) return;
    const amt = Number(refundInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      pushToast('error', 'Enter a valid refund amount.');
      return;
    }
    try {
      await apiRequest(`/stores/${store.id}/commerce/orders/${selectedOrder.id}/refund`, {
        method: 'POST',
        body: JSON.stringify({ amount: amt, toStoreCredit: refundToCredit, reason: 'Merchant dashboard refund' }),
      });
      pushToast('success', `Refunded ${formatMoney(amt, selectedOrder.currency)}${refundToCredit ? ' to store credit' : ''}.`);
      setRefundInput('');
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Refund failed.');
    }
  };

  const updateRmaStatus = async (rma: ReturnRma, next: ReturnRma['status']) => {
    try {
      await apiRequest(`/stores/${store.id}/commerce/returns/${rma.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      pushToast('success', `${rma.rmaNumber} marked ${next}.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to update RMA.');
    }
  };

  const statusTone = (s: OrderStatus) => {
    if (s === 'delivered' || s === 'confirmed') return 'success';
    if (s === 'shipped' || s === 'processing') return 'info';
    if (s === 'cancelled' || s === 'refunded') return 'danger';
    return 'warning';
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Orders, Fulfillment & Returns"
        description="Auditable order state machine, manual order entry, CSV export, shipment tracking, partial/full refunds, printable invoices, and RMA reverse logistics."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={exportOrdersCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={openManualOrderModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Order
            </button>
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg text-xs font-medium">
              <button
                type="button"
                onClick={() => setTab('orders')}
                className={`px-3 py-1 rounded-md ${tab === 'orders' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
              >
                Orders ({orders.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('returns')}
                className={`px-3 py-1 rounded-md ${tab === 'returns' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
              >
                Returns / RMA ({returns.length})
              </button>
            </div>
          </div>
        }
      />

      {tab === 'orders' && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search orders"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search order #, customer, tracking..."
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
              />
            </div>
            <select
              aria-label="Filter orders by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md"
            >
              <option value="all">All Order Statuses</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="processing">Processing</option>
              <option value="shipped">Shipped</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>

          {loading ? (
            <div className="h-48 rounded-lg bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
          ) : orders.length === 0 ? (
            <EmptyState title="No orders found" description="Orders placed via the Storefront, POS terminal, or manual entry will appear here." />
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="text-left px-4 py-3 font-medium">Order</th>
                      <th className="text-left px-3 py-3 font-medium">Customer</th>
                      <th className="text-left px-3 py-3 font-medium">Channel</th>
                      <th className="text-left px-3 py-3 font-medium">Status</th>
                      <th className="text-left px-3 py-3 font-medium">Payment</th>
                      <th className="text-right px-3 py-3 font-medium">Total</th>
                      <th className="text-right px-4 py-3 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {orders.map((o) => (
                      <tr key={o.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedOrder(o);
                              setTrackingInput(o.trackingNumber || '');
                            }}
                            className="font-mono-tabular font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            {o.orderNumber}
                          </button>
                          <div className="text-xs text-slate-500">{o.createdAt.slice(0, 10)}</div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-medium text-slate-900 dark:text-white">{o.customerName}</div>
                          <div className="text-xs text-slate-500">{o.customerEmail}</div>
                        </td>
                        <td className="px-3 py-3 text-xs capitalize text-slate-600 dark:text-slate-400">{o.channel}</td>
                        <td className="px-3 py-3">
                          <StatusText label={o.status} tone={statusTone(o.status)} />
                        </td>
                        <td className="px-3 py-3">
                          <StatusText
                            label={`${o.paymentStatus} · ${o.paymentProvider.replace('pos_', '')}`}
                            tone={o.paymentStatus === 'paid' ? 'success' : o.paymentStatus === 'refunded' ? 'danger' : 'warning'}
                          />
                        </td>
                        <td className="px-3 py-3 text-right font-mono-tabular font-medium">
                          {formatMoney(o.total, o.currency)}
                          {o.refundedTotal > 0 && (
                            <div className="text-xs text-rose-600">-{formatMoney(o.refundedTotal, o.currency)}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedOrder(o);
                                setTrackingInput(o.trackingNumber || '');
                              }}
                              className="px-2.5 py-1 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              Manage
                            </button>
                            <button
                              type="button"
                              onClick={() => setInvoiceOrder(o)}
                              aria-label={`Invoice for ${o.orderNumber}`}
                              className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                            >
                              <FileText className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {tab === 'returns' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left px-4 py-3 font-medium">RMA #</th>
                <th className="text-left px-3 py-3 font-medium">Order / Customer</th>
                <th className="text-left px-3 py-3 font-medium">Reason</th>
                <th className="text-left px-3 py-3 font-medium">Type</th>
                <th className="text-left px-3 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Workflow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {returns.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-mono-tabular font-medium">{r.rmaNumber}</td>
                  <td className="px-3 py-3">
                    <div className="font-medium">{r.orderNumber}</div>
                    <div className="text-xs text-slate-500">{r.customerName}</div>
                  </td>
                  <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-400">{r.reason}</td>
                  <td className="px-3 py-3 text-xs capitalize">{r.type.replace('_', ' ')}</td>
                  <td className="px-3 py-3">
                    <StatusText label={r.status} tone={r.status === 'completed' ? 'success' : 'info'} />
                  </td>
                  <td className="px-4 py-3 text-right space-x-1.5">
                    {r.status === 'requested' && (
                      <button type="button" onClick={() => updateRmaStatus(r, 'approved')} className="px-2.5 py-1 text-xs bg-blue-600 text-white rounded">
                        Approve
                      </button>
                    )}
                    {r.status === 'approved' && (
                      <button type="button" onClick={() => updateRmaStatus(r, 'completed')} className="px-2.5 py-1 text-xs bg-emerald-600 text-white rounded">
                        Receive & Restock
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Manual Order Modal */}
      <Modal open={manualModal} title="Create Manual / Phone / WhatsApp Order" onClose={() => setManualModal(false)} maxWidth="max-w-xl">
        <form onSubmit={createManualOrder} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="mo-name" className="block font-medium mb-1">Customer Name</label>
              <input id="mo-name" required value={moName} onChange={(e) => setMoName(e.target.value)} placeholder="Aarav Sharma" className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
            </div>
            <div>
              <label htmlFor="mo-email" className="block font-medium mb-1">Customer Email</label>
              <input id="mo-email" type="email" required value={moEmail} onChange={(e) => setMoEmail(e.target.value)} placeholder="aarav@example.in" className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="mo-curr" className="block font-medium mb-1">Currency</label>
              <select id="mo-curr" value={moCurrency} onChange={(e) => setMoCurrency(e.target.value)} className="w-full px-2.5 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg">
                {store.supportedCurrencies.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="mo-prov" className="block font-medium mb-1">Payment Method</label>
              <select id="mo-prov" value={moProvider} onChange={(e) => setMoProvider(e.target.value as Order['paymentProvider'])} className="w-full px-2.5 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg">
                <option value="phonepe">PhonePe (UPI)</option>
                <option value="paytm">Paytm (UPI / Wallet)</option>
                <option value="razorpay">Razorpay</option>
                <option value="stripe">Stripe Card</option>
                <option value="bank_transfer">Bank Transfer / NEFT</option>
                <option value="cod">Cash on Delivery</option>
              </select>
            </div>
            <div>
              <label htmlFor="mo-paid" className="block font-medium mb-1">Payment Status</label>
              <select id="mo-paid" value={moPaid} onChange={(e) => setMoPaid(e.target.value as 'paid' | 'unpaid')} className="w-full px-2.5 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg">
                <option value="paid">Paid</option>
                <option value="unpaid">Unpaid / Invoice Pending</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-medium">Order Line Items</span>
              <button
                type="button"
                onClick={() => {
                  if (catalogProducts[0]) {
                    setMoItems((prev) => [...prev, { productId: catalogProducts[0].id, quantity: 1 }]);
                  }
                }}
                className="text-blue-600 hover:underline font-medium"
              >
                + Add Line Item
              </button>
            </div>
            {moItems.map((row, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <select
                  value={row.productId}
                  onChange={(e) =>
                    setMoItems((prev) => prev.map((item, i) => (i === idx ? { ...item, productId: e.target.value } : item)))
                  }
                  className="flex-1 px-2.5 py-1.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                >
                  {catalogProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.sku}) — {formatMoney(p.price, store.defaultCurrency)}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={row.quantity}
                  onChange={(e) =>
                    setMoItems((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, quantity: Math.max(1, Number(e.target.value) || 1) } : item)),
                    )
                  }
                  className="w-16 px-2 py-1.5 text-center font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                />
                {moItems.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setMoItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-slate-400 hover:text-rose-600"
                    aria-label="Remove line item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div>
            <label htmlFor="mo-notes" className="block font-medium mb-1">Order Notes (Optional)</label>
            <input id="mo-notes" value={moNotes} onChange={(e) => setMoNotes(e.target.value)} placeholder="WhatsApp order · Deliver before 6 PM" className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setManualModal(false)} className="px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-lg">
              Cancel
            </button>
            <button type="submit" disabled={moSaving} className="px-4 py-2 font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg disabled:opacity-50">
              {moSaving ? 'Creating...' : 'Create Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Order Detail & State Machine Modal */}
      <Modal
        open={Boolean(selectedOrder)}
        title={selectedOrder ? `Order ${selectedOrder.orderNumber} · ${selectedOrder.channel.toUpperCase()}` : ''}
        onClose={() => setSelectedOrder(null)}
        maxWidth="max-w-2xl"
      >
        {selectedOrder && (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">{selectedOrder.customerName}</p>
                <p className="text-xs text-slate-500">
                  {selectedOrder.customerEmail} · {selectedOrder.shippingAddress.city}, {selectedOrder.shippingAddress.country}
                </p>
                {selectedOrder.paymentReference && (
                  <p className="text-xs font-mono-tabular text-emerald-700 dark:text-emerald-400 mt-1">
                    Payment Ref: {selectedOrder.paymentReference}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {ALLOWED_ORDER_TRANSITIONS[selectedOrder.status].map((nextStatus) => (
                  <button
                    key={nextStatus}
                    type="button"
                    onClick={() => updateOrderStatus(selectedOrder, nextStatus)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize ${
                      nextStatus === 'cancelled'
                        ? 'border border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400'
                        : 'bg-blue-600 text-white hover:bg-blue-700'
                    }`}
                  >
                    Mark {nextStatus}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-500">Line Items</p>
              {selectedOrder.items.map((it, idx) => (
                <div key={idx} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800/70">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{it.title}</p>
                    <p className="text-xs font-mono-tabular text-slate-500">
                      {it.sku} × {it.quantity}
                    </p>
                  </div>
                  <span className="font-mono-tabular font-medium">{formatMoney(it.lineTotal, selectedOrder.currency)}</span>
                </div>
              ))}
              <div className="pt-2 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-mono-tabular">{formatMoney(selectedOrder.subtotal, selectedOrder.currency)}</span>
                </div>
                {selectedOrder.discountTotal > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount ({selectedOrder.discountCode})</span>
                    <span className="font-mono-tabular">-{formatMoney(selectedOrder.discountTotal, selectedOrder.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Shipping ({selectedOrder.shippingMethod})</span>
                  <span className="font-mono-tabular">{formatMoney(selectedOrder.shippingTotal, selectedOrder.currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tax</span>
                  <span className="font-mono-tabular">{formatMoney(selectedOrder.taxTotal, selectedOrder.currency)}</span>
                </div>
                <div className="flex justify-between text-sm font-semibold text-slate-900 dark:text-white pt-1">
                  <span>Order Total</span>
                  <span className="font-mono-tabular">{formatMoney(selectedOrder.total, selectedOrder.currency)}</span>
                </div>
              </div>
            </div>

            {/* Shipment Tracking */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-lg space-y-2">
              <p className="text-xs font-semibold flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5" /> Shipment & Carrier Tracking
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  value={carrierInput}
                  onChange={(e) => setCarrierInput(e.target.value)}
                  placeholder="Carrier (Shiprocket / BlueDart / UPS)"
                  className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded w-44"
                />
                <input
                  value={trackingInput}
                  onChange={(e) => setTrackingInput(e.target.value)}
                  placeholder="Tracking number"
                  className="px-2.5 py-1.5 text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded flex-1"
                />
                <button type="button" onClick={saveTracking} className="px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded">
                  Save Tracking
                </button>
              </div>
            </div>

            {/* Partial / Full Refund */}
            {selectedOrder.total - selectedOrder.refundedTotal > 0.01 && (
              <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-lg space-y-2">
                <p className="text-xs font-semibold flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5" /> Issue Refund (Remaining:{' '}
                  {formatMoney(selectedOrder.total - selectedOrder.refundedTotal, selectedOrder.currency)})
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    step="0.01"
                    value={refundInput}
                    onChange={(e) => setRefundInput(e.target.value)}
                    placeholder="Amount"
                    className="px-2.5 py-1.5 text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded w-32"
                  />
                  <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                    <input type="checkbox" checked={refundToCredit} onChange={(e) => setRefundToCredit(e.target.checked)} />
                    Refund to Store Credit
                  </label>
                  <button type="button" onClick={processRefund} className="ml-auto px-3 py-1.5 text-xs font-medium bg-rose-600 hover:bg-rose-700 text-white rounded">
                    Process Refund
                  </button>
                </div>
              </div>
            )}

            {/* Auditable History */}
            <div>
              <p className="text-xs font-semibold text-slate-500 mb-2">Audit History</p>
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                {selectedOrder.history.map((h, i) => (
                  <li key={i} className="flex justify-between gap-4">
                    <span>
                      {h.event} <span className="text-slate-400">by {h.actor}</span>
                    </span>
                    <span className="font-mono-tabular text-slate-400 shrink-0">{h.at.slice(0, 16).replace('T', ' ')}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>

      {/* Printable Invoice / Packing Slip Modal */}
      <Modal open={Boolean(invoiceOrder)} title={invoiceOrder ? `Invoice & Packing Slip — ${invoiceOrder.orderNumber}` : ''} onClose={() => setInvoiceOrder(null)}>
        {invoiceOrder && (
          <div className="space-y-4 text-xs">
            <div className="flex justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <p className="font-display text-base font-bold text-slate-900 dark:text-white">{store.name}</p>
                <p className="text-slate-500">{store.address}</p>
                <p className="text-slate-500">{store.email}</p>
              </div>
              <div className="text-right">
                <p className="font-mono-tabular font-semibold">INVOICE #{invoiceOrder.orderNumber}</p>
                <p className="text-slate-500">Issued: {invoiceOrder.createdAt.slice(0, 10)}</p>
                <p className="text-slate-500 uppercase">
                  Payment: {invoiceOrder.paymentStatus} ({invoiceOrder.paymentProvider.replace('pos_', '')})
                </p>
                {invoiceOrder.paymentReference && (
                  <p className="font-mono-tabular text-slate-500">Ref: {invoiceOrder.paymentReference}</p>
                )}
              </div>
            </div>
            <div>
              <p className="font-semibold text-slate-700 dark:text-slate-300">Ship To:</p>
              <p>
                {invoiceOrder.customerName} ({invoiceOrder.customerEmail})
              </p>
              <p>
                {invoiceOrder.shippingAddress.line1}, {invoiceOrder.shippingAddress.city} {invoiceOrder.shippingAddress.postalCode},{' '}
                {invoiceOrder.shippingAddress.country}
              </p>
            </div>
            <table className="w-full border-t border-b border-slate-200 dark:border-slate-800">
              <thead>
                <tr className="text-left text-slate-500">
                  <th className="py-2">Item</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {invoiceOrder.items.map((it, idx) => (
                  <tr key={idx} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-2">
                      {it.title} <span className="font-mono-tabular text-slate-400">({it.sku})</span>
                    </td>
                    <td className="py-2 text-right font-mono-tabular">{it.quantity}</td>
                    <td className="py-2 text-right font-mono-tabular">{formatMoney(it.lineTotal, invoiceOrder.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex justify-between font-semibold text-sm">
              <span>Total ({invoiceOrder.currency})</span>
              <span className="font-mono-tabular">{formatMoney(invoiceOrder.total, invoiceOrder.currency)}</span>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md font-medium"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Invoice / Packing Slip
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

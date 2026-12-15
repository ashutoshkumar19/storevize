import { ArrowRightLeft, PackagePlus, Truck } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Modal, SectionHeader, StatusText } from '../../components/ui/Primitives';
import { apiRequest } from '../../lib/api';
import { calculateAvailableToPromise, formatMoney } from '../../../../shared/commerce-engine';
import type { Product, PurchaseOrder, StockMovement, Store, Supplier, Warehouse, WarehouseStock } from '../../../../shared/types';
import { useAppStore } from '../../store/useAppStore';

interface InventoryPayload {
  warehouses: Warehouse[];
  warehouseStocks: WarehouseStock[];
  movements: StockMovement[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  products: Product[];
}

export function InventorySuppliersSection({ store }: { store: Store }) {
  const { pushToast } = useAppStore();
  const [data, setData] = useState<InventoryPayload | null>(null);
  const [tab, setTab] = useState<'stock' | 'procurement' | 'audit'>('stock');
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [poOpen, setPoOpen] = useState(false);

  const [selProductId, setSelProductId] = useState('');
  const [selWarehouseId, setSelWarehouseId] = useState('');
  const [targetWarehouseId, setTargetWarehouseId] = useState('');
  const [reason, setReason] = useState<'restock' | 'adjustment' | 'transfer'>('restock');
  const [delta, setDelta] = useState('10');

  const [poSupplierId, setPoSupplierId] = useState('');
  const [poQty, setPoQty] = useState('15');

  const load = async () => {
    const res = await apiRequest<InventoryPayload>(`/stores/${store.id}/operations/inventory`);
    setData(res);
    if (!selProductId && res.products[0]) setSelProductId(res.products[0].id);
    if (!selWarehouseId && res.warehouses[0]) setSelWarehouseId(res.warehouses[0].id);
    if (!targetWarehouseId && res.warehouses[1]) setTargetWarehouseId(res.warehouses[1].id);
    if (!poSupplierId && res.suppliers[0]) setPoSupplierId(res.suppliers[0].id);
  };

  useEffect(() => {
    load();
  }, [store.id]);

  const submitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/stores/${store.id}/operations/inventory/adjust`, {
        method: 'POST',
        body: JSON.stringify({
          productId: selProductId,
          warehouseId: selWarehouseId,
          targetWarehouseId: reason === 'transfer' ? targetWarehouseId : undefined,
          delta: Number(delta),
          reason,
        }),
      });
      pushToast('success', reason === 'transfer' ? 'Warehouse stock transfer completed.' : 'Inventory updated and logged.');
      setAdjustOpen(false);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Stock operation failed.');
    }
  };

  const submitPo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/stores/${store.id}/operations/purchase-orders`, {
        method: 'POST',
        body: JSON.stringify({
          supplierId: poSupplierId,
          warehouseId: selWarehouseId,
          productId: selProductId,
          quantity: Number(poQty),
        }),
      });
      pushToast('success', 'Purchase order created.');
      setPoOpen(false);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to create purchase order.');
    }
  };

  const receivePo = async (po: PurchaseOrder) => {
    try {
      await apiRequest(`/stores/${store.id}/operations/purchase-orders/${po.id}/receive`, { method: 'POST' });
      pushToast('success', `Received ${po.poNumber} into warehouse stock.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Receiving failed.');
    }
  };

  if (!data) return <div className="h-48 rounded-lg bg-slate-200/70 dark:bg-slate-800 animate-pulse" />;

  const productTitle = (id: string) => data.products.find((p) => p.id === id)?.title || id;
  const warehouseName = (id: string) => data.warehouses.find((w) => w.id === id)?.code || id;
  const supplierName = (id: string) => data.suppliers.find((s) => s.id === id)?.name || id;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Inventory, Warehouses & Procurement"
        description="Multi-location Available-to-Promise (ATP) stock, inter-warehouse transfers, suppliers, purchase orders, and full audit trails."
        actions={
          <>
            <button
              type="button"
              onClick={() => setPoOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md whitespace-nowrap"
            >
              <Truck className="w-3.5 h-3.5" />
              New Purchase Order
            </button>
            <button
              type="button"
              onClick={() => setAdjustOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md whitespace-nowrap"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              Adjust / Transfer Stock
            </button>
          </>
        }
      />

      {/* Warehouses Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {data.warehouses.map((w) => (
          <div key={w.id} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
            <div className="flex items-center justify-between">
              <span className="font-mono-tabular text-xs font-semibold text-blue-600 dark:text-blue-400">{w.code}</span>
              <span className="text-xs text-slate-500">{w.isPosLocation ? 'POS & Fulfillment' : 'Central Warehouse'}</span>
            </div>
            <p className="font-medium text-sm text-slate-900 dark:text-white mt-1">{w.name}</p>
            <p className="text-xs text-slate-500 mt-0.5">{w.address || 'Primary facility'}</p>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg w-fit text-xs font-medium">
        {[
          { id: 'stock', label: 'Warehouse ATP Matrix' },
          { id: 'procurement', label: `Suppliers & POs (${data.purchaseOrders.length})` },
          { id: 'audit', label: `Stock Audit Log (${data.movements.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3 py-1 rounded-md ${tab === t.id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'stock' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Product / SKU</th>
                  <th className="text-left px-3 py-3 font-medium">Warehouse</th>
                  <th className="text-left px-3 py-3 font-medium">Batch</th>
                  <th className="text-right px-3 py-3 font-medium">On Hand</th>
                  <th className="text-right px-3 py-3 font-medium">Reserved</th>
                  <th className="text-right px-3 py-3 font-medium">ATP</th>
                  <th className="text-right px-4 py-3 font-medium">Incoming</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {data.warehouseStocks.map((ws, idx) => {
                  const atp = calculateAvailableToPromise(ws.onHand, ws.reserved);
                  const low = atp <= ws.reorderPoint;
                  return (
                    <tr key={`${ws.warehouseId}-${ws.productId}-${idx}`}>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{productTitle(ws.productId)}</td>
                      <td className="px-3 py-3 font-mono-tabular text-xs">{warehouseName(ws.warehouseId)}</td>
                      <td className="px-3 py-3 font-mono-tabular text-xs text-slate-500">{ws.batchCode || '—'}</td>
                      <td className="px-3 py-3 text-right font-mono-tabular">{ws.onHand}</td>
                      <td className="px-3 py-3 text-right font-mono-tabular text-slate-500">{ws.reserved}</td>
                      <td className={`px-3 py-3 text-right font-mono-tabular font-semibold ${low ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                        {atp} {low ? '(Reorder)' : ''}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular text-blue-600 dark:text-blue-400">{ws.incoming}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'procurement' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left px-4 py-3 font-medium">PO Number</th>
                <th className="text-left px-3 py-3 font-medium">Supplier</th>
                <th className="text-left px-3 py-3 font-medium">Destination</th>
                <th className="text-left px-3 py-3 font-medium">Expected</th>
                <th className="text-right px-3 py-3 font-medium">Total Cost</th>
                <th className="text-left px-3 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Receiving</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.purchaseOrders.map((po) => (
                <tr key={po.id}>
                  <td className="px-4 py-3 font-mono-tabular font-semibold">{po.poNumber}</td>
                  <td className="px-3 py-3">{supplierName(po.supplierId)}</td>
                  <td className="px-3 py-3 font-mono-tabular text-xs">{warehouseName(po.warehouseId)}</td>
                  <td className="px-3 py-3 font-mono-tabular text-xs">{po.expectedDate}</td>
                  <td className="px-3 py-3 text-right font-mono-tabular">{formatMoney(po.totalCost, store.defaultCurrency)}</td>
                  <td className="px-3 py-3"><StatusText label={po.status} tone={po.status === 'received' ? 'success' : 'info'} /></td>
                  <td className="px-4 py-3 text-right">
                    {po.status !== 'received' && (
                      <button
                        type="button"
                        onClick={() => receivePo(po)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 rounded"
                      >
                        <PackagePlus className="w-3.5 h-3.5" />
                        Receive Goods
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Timestamp</th>
                <th className="text-left px-3 py-3 font-medium">Product</th>
                <th className="text-left px-3 py-3 font-medium">Warehouse</th>
                <th className="text-left px-3 py-3 font-medium">Reason</th>
                <th className="text-right px-3 py-3 font-medium">Delta</th>
                <th className="text-left px-4 py-3 font-medium">Reference / Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.movements.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3 font-mono-tabular text-xs text-slate-500">{m.createdAt.slice(0, 16).replace('T', ' ')}</td>
                  <td className="px-3 py-3 text-xs font-medium">{productTitle(m.productId)}</td>
                  <td className="px-3 py-3 font-mono-tabular text-xs">{warehouseName(m.warehouseId)}</td>
                  <td className="px-3 py-3 text-xs capitalize">{m.reason.replace('_', ' ')}</td>
                  <td className={`px-3 py-3 text-right font-mono-tabular text-xs font-semibold ${m.delta > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {m.delta > 0 ? `+${m.delta}` : m.delta}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{m.referenceId} · {m.actor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={adjustOpen} title="Adjust or Transfer Warehouse Stock" onClose={() => setAdjustOpen(false)}>
        <form onSubmit={submitAdjustment} className="space-y-4">
          <div>
            <label htmlFor="inv-reason" className="block text-xs font-medium mb-1">Operation</label>
            <select id="inv-reason" value={reason} onChange={(e) => setReason(e.target.value as typeof reason)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg">
              <option value="restock">Restock (+)</option>
              <option value="adjustment">Manual Cycle Adjustment (+/-)</option>
              <option value="transfer">Transfer Between Warehouses</option>
            </select>
          </div>
          <div>
            <label htmlFor="inv-prod" className="block text-xs font-medium mb-1">Product</label>
            <select id="inv-prod" value={selProductId} onChange={(e) => setSelProductId(e.target.value)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg">
              {data.products.map((p) => <option key={p.id} value={p.id}>{p.title} ({p.stock} total)</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="inv-wh" className="block text-xs font-medium mb-1">{reason === 'transfer' ? 'Source Warehouse' : 'Warehouse'}</label>
            <select id="inv-wh" value={selWarehouseId} onChange={(e) => setSelWarehouseId(e.target.value)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg">
              {data.warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
            </select>
          </div>
          {reason === 'transfer' && (
            <div>
              <label htmlFor="inv-wh2" className="block text-xs font-medium mb-1">Destination Warehouse</label>
              <select id="inv-wh2" value={targetWarehouseId} onChange={(e) => setTargetWarehouseId(e.target.value)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg">
                {data.warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="inv-delta" className="block text-xs font-medium mb-1">Quantity</label>
            <input id="inv-delta" type="number" required value={delta} onChange={(e) => setDelta(e.target.value)} className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAdjustOpen(false)} className="px-4 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg">Apply Movement</button>
          </div>
        </form>
      </Modal>

      <Modal open={poOpen} title="Create Supplier Purchase Order" onClose={() => setPoOpen(false)}>
        <form onSubmit={submitPo} className="space-y-4">
          <div>
            <label htmlFor="po-sup" className="block text-xs font-medium mb-1">Supplier</label>
            <select id="po-sup" value={poSupplierId} onChange={(e) => setPoSupplierId(e.target.value)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg">
              {data.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name} (Lead: {s.leadTimeDays}d)</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="po-prod" className="block text-xs font-medium mb-1">Product</label>
            <select id="po-prod" value={selProductId} onChange={(e) => setSelProductId(e.target.value)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg">
              {data.products.map((p) => <option key={p.id} value={p.id}>{p.title} (Unit Cost: {p.costPrice})</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="po-qty" className="block text-xs font-medium mb-1">Order Quantity</label>
            <input id="po-qty" type="number" min="1" required value={poQty} onChange={(e) => setPoQty(e.target.value)} className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPoOpen(false)} className="px-4 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg">Issue Purchase Order</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

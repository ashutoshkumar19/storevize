import { ArrowRightCircle, Building2, Repeat } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { SectionHeader, StatusText } from '../../components/ui/Primitives';
import { apiRequest } from '../../lib/api';
import { formatMoney } from '../../../../shared/commerce-engine';
import type { B2bCompany, B2bQuote, Store, SubscriptionPlanRecord } from '../../../../shared/types';
import { useAppStore } from '../../store/useAppStore';

export function B2bSubscriptionsSection({ store }: { store: Store }) {
  const { pushToast } = useAppStore();
  const [companies, setCompanies] = useState<B2bCompany[]>([]);
  const [quotes, setQuotes] = useState<B2bQuote[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionPlanRecord[]>([]);

  const load = async () => {
    const res = await apiRequest<{
      companies: B2bCompany[];
      quotes: B2bQuote[];
      subscriptions: SubscriptionPlanRecord[];
    }>(`/stores/${store.id}/operations/b2b-subscriptions`);
    setCompanies(res.companies);
    setQuotes(res.quotes);
    setSubscriptions(res.subscriptions);
  };

  useEffect(() => {
    load();
  }, [store.id]);

  const convertQuote = async (q: B2bQuote) => {
    try {
      const res = await apiRequest<{ order: { orderNumber: string } }>(`/stores/${store.id}/operations/b2b/quotes/${q.id}/convert`, {
        method: 'POST',
      });
      pushToast('success', `Converted ${q.quoteNumber} into wholesale order ${res.order.orderNumber}.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Quote conversion failed.');
    }
  };

  const updateSub = async (s: SubscriptionPlanRecord, status: SubscriptionPlanRecord['status']) => {
    try {
      await apiRequest(`/stores/${store.id}/operations/subscriptions/${s.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      pushToast('success', `Subscription for ${s.customerName} is now ${status}.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="B2B Wholesale & Recurring Subscriptions"
        description="Manage company accounts, Net payment terms, wholesale quote-to-order workflows, and recurring billing lifecycles."
      />

      {/* B2B Companies & Quotes */}
      <div className="space-y-4">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <Building2 className="w-4 h-4 text-blue-600" />
          Wholesale Company Accounts & Active Quotes
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {companies.map((c) => (
            <div key={c.id} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-sm text-slate-900 dark:text-white">{c.name}</p>
                <StatusText label={c.approved ? 'approved' : 'pending'} tone="success" />
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Tax ID: <span className="font-mono-tabular">{c.taxId}</span> · {c.taxExempt ? 'Tax Exempt' : 'Standard Tax'} · Net-{c.netTermsDays}
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2 text-xs pt-3 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-slate-500 block">Credit Limit</span>
                  <span className="font-mono-tabular font-semibold">{formatMoney(c.creditLimit, store.defaultCurrency)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Credit Used</span>
                  <span className="font-mono-tabular font-semibold">{formatMoney(c.creditUsed, store.defaultCurrency)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Price List</span>
                  <span className="font-mono-tabular font-semibold text-blue-600">-{c.wholesaleDiscountPercent}% (MOQ {c.minOrderQty})</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Quote #</th>
                <th className="text-left px-3 py-3 font-medium">Company</th>
                <th className="text-left px-3 py-3 font-medium">Items</th>
                <th className="text-right px-3 py-3 font-medium">Subtotal</th>
                <th className="text-left px-3 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {quotes.map((q) => (
                <tr key={q.id}>
                  <td className="px-4 py-3 font-mono-tabular font-semibold">{q.quoteNumber}</td>
                  <td className="px-3 py-3">
                    <div className="font-medium">{q.companyName}</div>
                    <div className="text-xs text-slate-500">{q.notes}</div>
                  </td>
                  <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-400">
                    {q.items.map((i) => `${i.quantity}× ${i.title}`).join(', ')}
                  </td>
                  <td className="px-3 py-3 text-right font-mono-tabular font-medium">{formatMoney(q.subtotal, store.defaultCurrency)}</td>
                  <td className="px-3 py-3"><StatusText label={q.status} tone={q.status === 'converted' ? 'success' : 'info'} /></td>
                  <td className="px-4 py-3 text-right">
                    {q.status !== 'converted' && (
                      <button
                        type="button"
                        onClick={() => convertQuote(q)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 rounded whitespace-nowrap"
                      >
                        <ArrowRightCircle className="w-3.5 h-3.5" />
                        Convert to Order
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Subscriptions */}
      <div className="space-y-3 pt-2">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <Repeat className="w-4 h-4 text-blue-600" />
          Recurring Subscriptions & Billing Schedules
        </h2>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Subscriber</th>
                <th className="text-left px-3 py-3 font-medium">Plan</th>
                <th className="text-left px-3 py-3 font-medium">Cadence</th>
                <th className="text-right px-3 py-3 font-medium">Amount</th>
                <th className="text-left px-3 py-3 font-medium">Next Renewal</th>
                <th className="text-left px-3 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Lifecycle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {subscriptions.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-medium">{s.customerName}</td>
                  <td className="px-3 py-3 text-xs">{s.productTitle}</td>
                  <td className="px-3 py-3 text-xs capitalize">{s.interval}</td>
                  <td className="px-3 py-3 text-right font-mono-tabular">{formatMoney(s.price, s.currency)}</td>
                  <td className="px-3 py-3 font-mono-tabular text-xs">{s.nextBillingDate}</td>
                  <td className="px-3 py-3">
                    <StatusText label={s.status} tone={s.status === 'active' ? 'success' : s.status === 'paused' ? 'warning' : 'danger'} />
                  </td>
                  <td className="px-4 py-3 text-right space-x-1.5">
                    {s.status === 'active' && (
                      <button type="button" onClick={() => updateSub(s, 'paused')} className="px-2.5 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded">
                        Pause
                      </button>
                    )}
                    {s.status === 'paused' && (
                      <button type="button" onClick={() => updateSub(s, 'active')} className="px-2.5 py-1 text-xs bg-emerald-600 text-white rounded">
                        Resume
                      </button>
                    )}
                    {s.status !== 'cancelled' && (
                      <button type="button" onClick={() => updateSub(s, 'cancelled')} className="px-2.5 py-1 text-xs text-rose-600 hover:underline">
                        Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

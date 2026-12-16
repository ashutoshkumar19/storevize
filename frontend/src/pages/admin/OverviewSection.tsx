import { CheckCircle2, ChevronRight, Download, RefreshCw } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { SectionHeader, StatTile } from '../../components/ui/Primitives';
import { apiRequest, getStorefrontLaunchUrl } from '../../lib/api';
import { formatMoney } from '../../../../shared/commerce-engine';
import type { Store } from '../../../../shared/types';
import { type AdminSection, useAppStore } from '../../store/useAppStore';

interface AnalyticsPayload {
  totalRevenue: number;
  netRevenue: number;
  refundedTotal: number;
  orderCount: number;
  averageOrderValue: number;
  taxCollected: number;
  discountGiven: number;
  uniqueCustomers: number;
  returningCustomers: number;
  repeatPurchaseRate: number;
  lowStockCount: number;
  salesByChannel: { channel: string; revenue: number; orders: number }[];
  salesByCategory: { category: string; revenue: number; units: number }[];
  topProducts: { productId: string; title: string; units: number; revenue: number }[];
  dailyTrend: { date: string; revenue: number; orders: number }[];
}

export function OverviewSection({ store }: { store: Store }) {
  const { setView } = useAppStore();
  const [days, setDays] = useState('30');
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [showChecklist, setShowChecklist] = useState(true);

  const load = async (d = days) => {
    setLoading(true);
    try {
      const res = await apiRequest<AnalyticsPayload>(`/stores/${store.id}/growth/analytics?days=${d}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(days);
  }, [store.id, days]);

  const exportCsv = () => {
    if (!data) return;
    const rows = [
      ['Metric', 'Value'],
      ['Store', store.name],
      ['Window Days', days],
      ['Gross Revenue', String(data.totalRevenue)],
      ['Net Revenue', String(data.netRevenue)],
      ['Orders', String(data.orderCount)],
      ['Average Order Value', String(data.averageOrderValue)],
      ['Tax Collected', String(data.taxCollected)],
      ['Discounts Given', String(data.discountGiven)],
      ['Repeat Purchase Rate %', String(data.repeatPurchaseRate)],
      [],
      ['Top Product', 'Units', 'Revenue'],
      ...data.topProducts.map((p) => [p.title, String(p.units), String(p.revenue)]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${store.slug}-analytics-${days}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const setupSteps: { title: string; detail: string; action: string; target: AdminSection | 'storefront' }[] = [
    {
      title: 'Review your Instant Site theme & layout',
      detail: `Active theme: ${store.activeThemeId.replace(/-/g, ' ')}`,
      action: 'Customize Site',
      target: 'themes',
    },
    {
      title: 'Manage catalog products & variants',
      detail: 'Add physical, digital, bundle, or subscription items',
      action: 'Open Catalog',
      target: 'catalog',
    },
    {
      title: 'Configure payments, shipping & tax rules',
      detail: 'Stripe, PayPal, Razorpay, COD, zones & tax rules',
      action: 'Configure',
      target: 'integrations',
    },
    {
      title: 'Test checkout on your live storefront',
      detail: `Visit ${store.slug} storefront as a shopper`,
      action: 'Open Store',
      target: 'storefront',
    },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Dashboard"
        description={`Welcome back to ${store.name}. Track sales performance, channel attribution, and store readiness.`}
        actions={
          <>
            <select
              aria-label="Analytics date range"
              value={days}
              onChange={(e) => setDays(e.target.value)}
              className="px-3 py-1.5 text-xs font-semibold bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded-md"
            >
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="365">Last 12 months</option>
            </select>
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
              onClick={() => load(days)}
              aria-label="Refresh analytics"
              className="p-1.5 bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 rounded-md"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </>
        }
      />

      {/* Signature "To-do list" Merchant Launch Checklist */}
      {showChecklist && (
        <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F8FAFC] dark:bg-slate-900 border-b border-[#DCE3EC] dark:border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#008A4B]" />
              <h2 className="font-display text-sm font-bold text-[#1C2532] dark:text-white">
                Store Setup Checklist · Ready to Sell
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowChecklist(false)}
              className="text-xs font-semibold text-[#5C6B7A] hover:text-[#1C2532] dark:hover:text-white"
            >
              Hide checklist
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E5EAF0] dark:divide-slate-800">
            {setupSteps.map((step) => (
              <button
                key={step.title}
                type="button"
                onClick={() =>
                  step.target === 'storefront'
                    ? window.open(getStorefrontLaunchUrl(store.slug, store.customDomain), '_blank', 'noopener')
                    : setView({ name: 'admin', section: step.target })
                }
                className="p-4 text-left hover:bg-[#F4F8FF] dark:hover:bg-slate-800/50 transition-colors flex flex-col justify-between gap-3 group"
              >
                <div>
                  <p className="text-xs font-bold text-[#1C2532] dark:text-slate-100 group-hover:text-[#1875F0] transition-colors">
                    {step.title}
                  </p>
                  <p className="text-xs text-[#5C6B7A] dark:text-slate-400 mt-1">{step.detail}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1875F0]">
                  {step.action} <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {loading || !data ? (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-24 rounded-md bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <StatTile
              label="Gross Revenue"
              value={formatMoney(data.totalRevenue, store.defaultCurrency)}
              sublabel={`Net ${formatMoney(data.netRevenue, store.defaultCurrency)}`}
            />
            <StatTile
              label="Orders"
              value={String(data.orderCount)}
              sublabel={`${data.uniqueCustomers} unique buyers`}
            />
            <StatTile
              label="Average Order Value"
              value={formatMoney(data.averageOrderValue, store.defaultCurrency)}
              sublabel={`Tax ${formatMoney(data.taxCollected, store.defaultCurrency)}`}
            />
            <StatTile
              label="Repeat Purchase Rate"
              value={`${data.repeatPurchaseRate}%`}
              sublabel={`${data.returningCustomers} returning buyers`}
            />
            <StatTile
              label="Low-Stock Alerts"
              value={String(data.lowStockCount)}
              sublabel={data.lowStockCount > 0 ? 'Reorder threshold reached' : 'All SKUs nominal'}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 p-5 bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-display text-sm font-bold text-[#1C2532] dark:text-white">Daily Revenue</h2>
                  <p className="text-xs text-[#5C6B7A] dark:text-slate-400">
                    Aggregated in {store.defaultCurrency} across Instant Site, POS, B2B &amp; subscriptions
                  </p>
                </div>
              </div>
              <div className="h-64 w-full">
                {data.dailyTrend.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.dailyTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF0" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#6B7A8C" />
                      <YAxis tick={{ fontSize: 11 }} stroke="#6B7A8C" />
                      <Tooltip
                        formatter={(val) => formatMoney(Number(val ?? 0), store.defaultCurrency)}
                        contentStyle={{ fontSize: '12px', borderRadius: '6px', borderColor: '#DCE3EC' }}
                      />
                      <Bar dataKey="revenue" fill="#1875F0" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-[#5C6B7A]">
                    No orders recorded in this date window yet.
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 p-5 bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md flex flex-col justify-between">
              <div>
                <h2 className="font-display text-sm font-bold text-[#1C2532] dark:text-white">Sales by Channel</h2>
                <p className="text-xs text-[#5C6B7A] dark:text-slate-400 mt-0.5">Revenue distribution across channels</p>
                <div className="mt-4 space-y-3">
                  {data.salesByChannel.length === 0 ? (
                    <p className="text-xs text-[#5C6B7A] py-6">No channel data yet.</p>
                  ) : (
                    data.salesByChannel.map((ch) => {
                      const pct = data.totalRevenue > 0 ? Math.round((ch.revenue / data.totalRevenue) * 100) : 0;
                      return (
                        <div key={ch.channel}>
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="font-semibold capitalize text-[#1C2532] dark:text-slate-200">{ch.channel}</span>
                            <span className="font-mono-tabular text-[#5C6B7A] dark:text-slate-400">
                              {formatMoney(ch.revenue, store.defaultCurrency)} · {ch.orders} orders ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 bg-[#EEF2F7] dark:bg-slate-800 rounded-full overflow-hidden">
                            <div className="h-full bg-[#1875F0] rounded-full" style={{ width: `${Math.max(4, pct)}%` }} />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#E5EAF0] dark:border-slate-800">
                <h3 className="text-xs font-bold text-[#1C2532] dark:text-white mb-2">Sales by Category</h3>
                <div className="space-y-1.5">
                  {data.salesByCategory.map((c) => (
                    <div key={c.category} className="flex items-center justify-between text-xs">
                      <span className="text-[#5C6B7A] dark:text-slate-400">{c.category}</span>
                      <span className="font-mono-tabular font-semibold text-[#1C2532] dark:text-slate-100">
                        {formatMoney(c.revenue, store.defaultCurrency)} ({c.units} units)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5EAF0] dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#1C2532] dark:text-white">Top Performing Products</h2>
              <span className="text-xs text-[#5C6B7A]">Ranked by gross revenue</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F8FAFC] dark:bg-slate-800/50 text-xs text-[#5C6B7A] border-b border-[#E5EAF0] dark:border-slate-800">
                  <tr>
                    <th className="text-left px-5 py-2.5 font-semibold">Product</th>
                    <th className="text-right px-5 py-2.5 font-semibold">Units Sold</th>
                    <th className="text-right px-5 py-2.5 font-semibold">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF0] dark:divide-slate-800">
                  {data.topProducts.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-5 py-8 text-center text-xs text-[#5C6B7A]">
                        No product sales yet. Place a storefront or POS order to populate live analytics.
                      </td>
                    </tr>
                  ) : (
                    data.topProducts.map((p) => (
                      <tr key={p.productId} className="hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40">
                        <td className="px-5 py-3 font-medium text-[#1C2532] dark:text-slate-100">{p.title}</td>
                        <td className="px-5 py-3 text-right font-mono-tabular text-[#5C6B7A] dark:text-slate-300">{p.units}</td>
                        <td className="px-5 py-3 text-right font-mono-tabular font-semibold text-[#1C2532] dark:text-slate-100">
                          {formatMoney(p.revenue, store.defaultCurrency)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

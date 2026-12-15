import { ArrowLeft, CheckCircle2, Play, RefreshCw, Server, ShieldAlert } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { SectionHeader, StatTile, StatusText } from '../components/ui/Primitives';
import { apiRequest } from '../lib/api';
import type { AuditLog, BackgroundJob, FeatureFlag, Store, Tenant } from '../../../shared/types';
import { useAppStore } from '../store/useAppStore';

interface PlatformOverview {
  databaseDriver: 'postgres' | 'local-disk';
  uptimeSeconds: number;
  memoryMb: number;
  counts: { tenants: number; stores: number; users: number; products: number; orders: number; queuedJobs: number };
  tenants: Tenant[];
  stores: Store[];
  backgroundJobs: BackgroundJob[];
  auditLogs: AuditLog[];
  featureFlags: FeatureFlag[];
}

const MODULE_MATRIX = [
  '01. Merchant Onboarding & Accounts', '02. Multi-Tenancy & RBAC', '03. Product Catalog & Types',
  '04. Variants & Bundles', '05. Multi-Warehouse Inventory', '06. Suppliers & Purchase Orders',
  '07. Customer CRM & Groups', '08. Cart & Multi-Step Checkout', '09. Order State Machine & Invoices',
  '10. Payment Provider Adapters', '11. Shipping Zones & Carriers', '12. Tax Engine & Jurisdictions',
  '13. Discounts & BOGO Campaigns', '14. Gift Cards & Store Credit', '15. Customer Wishlists',
  '16. Recurring Subscriptions', '17. B2B Wholesale & Quotes', '18. Point of Sale (POS)',
  '19. Multi-Store & Multi-Brand', '20. Multi-Currency Conversion', '21. Multilingual Translations',
  '22. Six Switchable Themes', '23. Visual Section Page Builder', '24. CMS Pages & Blog',
  '25. Technical SEO & Metadata', '26. Marketing & Recovery', '27. Loyalty & Referrals',
  '28. Returns & RMA Logistics', '29. Marketplace Adapters', '30. Headless Storefront API',
  '31. REST API Keys & Webhooks', '32. Extension Architecture', '33. Workflow Automation Engine',
  '34. Database-Backed Analytics', '35. Customer Support Inbox', '36. Optional AI Commerce Layer',
  '37. Platform Administration', '38. Security, RLS & Audit Logs', '39. Docker Self-Hosting Ops',
];

export function PlatformAdminPage() {
  const { setView, pushToast } = useAppStore();
  const [data, setData] = useState<PlatformOverview | null>(null);
  const [tab, setTab] = useState<'tenants' | 'jobs' | 'flags' | 'audit' | 'matrix'>('tenants');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOverview = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<PlatformOverview>('/platform/overview');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load platform console.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const processJobs = async () => {
    try {
      const res = await apiRequest<{ processed: number }>('/platform/jobs/process', { method: 'POST' });
      pushToast('success', `Processed ${res.processed} queued background jobs.`);
      await loadOverview();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to run queue processor.');
    }
  };

  const toggleFlag = async (flag: FeatureFlag) => {
    try {
      await apiRequest(`/platform/feature-flags/${flag.key}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !flag.enabled }),
      });
      pushToast('success', `${flag.label} ${!flag.enabled ? 'enabled' : 'disabled'}.`);
      await loadOverview();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to update flag.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] dark:bg-slate-950 text-[#1C2532] dark:text-slate-100">
      <header className="bg-[#1F2A37] text-white border-b border-slate-800 px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Server className="w-5 h-5 text-[#60A5FA]" />
          <span className="font-display font-bold text-base whitespace-nowrap">StoreVize Platform Administration</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setView({ name: 'admin', section: 'overview' })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white rounded-md whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Merchant Control Panel
          </button>
          <button
            type="button"
            onClick={loadOverview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-600 rounded-md hover:bg-white/10 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="max-w-7xl mx-auto px-6 py-8 space-y-6 focus:outline-none">
        <SectionHeader
          title="Platform Governance & Multi-Tenant Operations"
          description="Isolated super-admin console for tenant oversight, background job queues, system health, feature flags, and audit logs."
          actions={
            <button
              type="button"
              onClick={processJobs}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1875F0] hover:bg-[#1261C9] rounded-md whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Run Queued Jobs
            </button>
          }
        />

        {error && (
          <div className="p-4 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading || !data ? (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-24 rounded-lg bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              <StatTile label="Active Tenants" value={String(data.counts.tenants)} sublabel={`${data.counts.stores} independent stores`} />
              <StatTile label="Catalog Objects" value={String(data.counts.products)} sublabel="Across all tenants" />
              <StatTile label="Persisted Orders" value={String(data.counts.orders)} sublabel="Storefront, POS & B2B" />
              <StatTile label="Storage Driver" value={data.databaseDriver === 'postgres' ? 'PostgreSQL' : 'Local Disk'} sublabel={`Memory ${data.memoryMb} MB`} />
              <StatTile label="Queued Jobs" value={String(data.counts.queuedJobs)} sublabel={`Uptime ${data.uptimeSeconds}s`} />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 rounded-lg w-fit flex-wrap">
              {[
                { id: 'tenants', label: 'Tenants & Stores' },
                { id: 'jobs', label: `Background Jobs (${data.backgroundJobs.length})` },
                { id: 'flags', label: 'Feature Flags' },
                { id: 'audit', label: 'Security Audit Log' },
                { id: 'matrix', label: '39-Module Matrix' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id as typeof tab)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    tab === t.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'tenants' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="text-left px-4 py-3 font-medium">Tenant</th>
                      <th className="text-left px-4 py-3 font-medium">Plan</th>
                      <th className="text-left px-4 py-3 font-medium">Stores</th>
                      <th className="text-left px-4 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {data.tenants.map((t) => {
                      const tStores = data.stores.filter((s) => s.tenantId === t.id);
                      return (
                        <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-3 font-medium">
                            <div>{t.name}</div>
                            <div className="text-xs font-mono-tabular text-slate-500">{t.id}</div>
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-400 text-xs">{t.plan}</td>
                          <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                            {tStores.map((s) => `${s.name} (${s.activeThemeId})`).join(' · ')}
                          </td>
                          <td className="px-4 py-3">
                            <StatusText label={t.status} tone="success" />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'jobs' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="text-left px-4 py-3 font-medium">Queue</th>
                      <th className="text-left px-4 py-3 font-medium">Summary</th>
                      <th className="text-left px-4 py-3 font-medium">Attempts</th>
                      <th className="text-left px-4 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {data.backgroundJobs.map((j) => (
                      <tr key={j.id}>
                        <td className="px-4 py-3 font-mono-tabular text-xs">{j.queue}</td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{j.payloadSummary}</td>
                        <td className="px-4 py-3 font-mono-tabular text-xs">{j.attempts}</td>
                        <td className="px-4 py-3">
                          <StatusText
                            label={j.status}
                            tone={j.status === 'completed' ? 'success' : j.status === 'failed' ? 'danger' : 'warning'}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'flags' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800">
                {data.featureFlags.map((flag) => (
                  <div key={flag.key} className="p-4 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{flag.label}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{flag.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleFlag(flag)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                        flag.enabled
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {flag.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {tab === 'audit' && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="text-left px-4 py-3 font-medium">Timestamp</th>
                      <th className="text-left px-4 py-3 font-medium">Actor</th>
                      <th className="text-left px-4 py-3 font-medium">Action</th>
                      <th className="text-left px-4 py-3 font-medium">Resource</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {data.auditLogs.map((a) => (
                      <tr key={a.id}>
                        <td className="px-4 py-3 font-mono-tabular text-xs text-slate-500">{a.at.slice(0, 19).replace('T', ' ')}</td>
                        <td className="px-4 py-3 text-xs">{a.actor}</td>
                        <td className="px-4 py-3 font-mono-tabular text-xs text-blue-700 dark:text-blue-400">{a.action}</td>
                        <td className="px-4 py-3 text-xs">{a.resource}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'matrix' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {MODULE_MATRIX.map((mod) => (
                  <div key={mod} className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-800 dark:text-slate-200">{mod}</span>
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400 shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Active
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

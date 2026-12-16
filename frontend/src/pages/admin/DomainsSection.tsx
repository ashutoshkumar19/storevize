import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { SectionHeader } from '../../components/ui/Primitives';
import { apiRequest, getStorefrontLaunchUrl } from '../../lib/api';
import { useAppStore } from '../../store/useAppStore';
import type { RegistrarGuide } from '../../../../shared/domain-dns-engine';
import type {
  CustomDomainRecord,
  DnsRecordType,
  DomainDnsCheckResult,
  DomainRedirectMode,
  SslProviderMode,
  Store,
} from '../../../../shared/types';

interface DomainsListPayload {
  domains: CustomDomainRecord[];
  storeSlug: string;
  defaultStorefrontUrl: string;
  primaryDomain: string | null;
  edgeConfig: { edgeIpv4: string; edgeIpv6: string; cnameTarget: string };
  sandboxVerificationAllowed: boolean;
  registrarGuides: RegistrarGuide[];
}

const DNS_PRESETS: {
  label: string;
  type: DnsRecordType;
  name: string;
  value: string;
  ttl: number;
  priority?: number;
  comment: string;
}[] = [
  {
    label: 'Google Workspace MX',
    type: 'MX',
    name: '@',
    value: 'smtp.google.com',
    ttl: 3600,
    priority: 1,
    comment: 'Google Workspace mail routing',
  },
  {
    label: 'Microsoft 365 MX',
    type: 'MX',
    name: '@',
    value: 'mail.protection.outlook.com',
    ttl: 3600,
    priority: 0,
    comment: 'Microsoft 365 Exchange Online',
  },
  {
    label: 'Zoho Mail MX',
    type: 'MX',
    name: '@',
    value: 'mx.zoho.in',
    ttl: 3600,
    priority: 10,
    comment: 'Zoho Mail India/Global',
  },
  {
    label: 'Google Site Verification',
    type: 'TXT',
    name: '@',
    value: 'google-site-verification=replace-with-your-token',
    ttl: 3600,
    comment: 'Google Search Console ownership',
  },
];

export function DomainsSection({
  store,
  onStoreUpdated,
}: {
  store: Store;
  onStoreUpdated: (s: Store) => void;
}) {
  const { pushToast, setView } = useAppStore();
  const [payload, setPayload] = useState<DomainsListPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeGuideId, setActiveGuideId] = useState<string>('cloudflare');

  // Connect form
  const [hostname, setHostname] = useState('');
  const [sslProvider, setSslProvider] = useState<SslProviderMode>('letsencrypt_auto');
  const [redirectMode, setRedirectMode] = useState<DomainRedirectMode>('none');
  const [emailAuthEnabled, setEmailAuthEnabled] = useState(true);
  const [isPrimary, setIsPrimary] = useState(true);
  const [connecting, setConnecting] = useState(false);

  // Verification & export
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [lastCheck, setLastCheck] = useState<DomainDnsCheckResult | null>(null);
  const [exportModal, setExportModal] = useState<{ format: string; filename: string; content: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Custom DNS Zone Record form
  const [recType, setRecType] = useState<DnsRecordType>('TXT');
  const [recName, setRecName] = useState('@');
  const [recValue, setRecValue] = useState('');
  const [recTtl, setRecTtl] = useState('3600');
  const [recPriority, setRecPriority] = useState('10');
  const [recProxied, setRecProxied] = useState(false);
  const [recComment, setRecComment] = useState('');
  const [savingRecord, setSavingRecord] = useState(false);

  const loadDomains = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<DomainsListPayload>(`/stores/${store.id}/domains`);
      setPayload(res);
      setSelectedId((prev) => {
        if (prev && res.domains.some((d) => d.id === prev)) return prev;
        return res.domains.find((d) => d.isPrimary)?.id ?? res.domains[0]?.id ?? null;
      });
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to load custom domains.');
    } finally {
      setLoading(false);
    }
  }, [store.id, pushToast]);

  useEffect(() => {
    void loadDomains();
  }, [loadDomains]);

  const selectedDomain = payload?.domains.find((d) => d.id === selectedId) ?? payload?.domains[0] ?? null;

  const copyText = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    });
  };

  const handleConnectDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hostname.trim()) return;
    setConnecting(true);
    try {
      const res = await apiRequest<{ domain: CustomDomainRecord }>(`/stores/${store.id}/domains`, {
        method: 'POST',
        body: JSON.stringify({
          hostname: hostname.trim(),
          isPrimary,
          redirectMode,
          sslProvider,
          emailAuthEnabled,
        }),
      });
      setHostname('');
      setSelectedId(res.domain.id);
      setLastCheck(null);
      pushToast('success', `Connected "${res.domain.hostname}". Add the DNS records below to verify & issue TLS.`);
      await loadDomains();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to connect domain.');
    } finally {
      setConnecting(false);
    }
  };

  const handleVerify = async (domain: CustomDomainRecord, simulateVerified: boolean) => {
    setVerifyingId(domain.id);
    try {
      const res = await apiRequest<{ domain: CustomDomainRecord; check: DomainDnsCheckResult }>(
        `/stores/${store.id}/domains/${domain.id}/verify`,
        {
          method: 'POST',
          body: JSON.stringify({ simulateVerified }),
        },
      );
      setLastCheck(res.check);
      if (res.domain.verificationStatus === 'verified') {
        if (res.domain.isPrimary) {
          onStoreUpdated({ ...store, customDomain: res.domain.hostname });
        }
        pushToast('success', `${res.domain.hostname} verified and TLS certificate activated.`);
      } else {
        pushToast('info', res.check.summary);
      }
      await loadDomains();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'DNS verification failed.');
    } finally {
      setVerifyingId(null);
    }
  };

  const handleUpdateSettings = async (
    domain: CustomDomainRecord,
    patch: Partial<{
      isPrimary: boolean;
      forceHttps: boolean;
      hstsEnabled: boolean;
      redirectMode: DomainRedirectMode;
      sslProvider: SslProviderMode;
      emailAuthEnabled: boolean;
    }>,
  ) => {
    try {
      const res = await apiRequest<{ domain: CustomDomainRecord }>(`/stores/${store.id}/domains/${domain.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (patch.isPrimary && res.domain.verificationStatus === 'verified') {
        onStoreUpdated({ ...store, customDomain: res.domain.hostname });
      }
      pushToast('success', `Updated domain settings for ${domain.hostname}.`);
      await loadDomains();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to update domain settings.');
    }
  };

  const handleDeleteDomain = async (domain: CustomDomainRecord) => {
    try {
      await apiRequest(`/stores/${store.id}/domains/${domain.id}`, { method: 'DELETE' });
      if (store.customDomain.toLowerCase() === domain.hostname.toLowerCase()) {
        onStoreUpdated({ ...store, customDomain: '' });
      }
      pushToast('info', `Disconnected ${domain.hostname}.`);
      await loadDomains();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to disconnect domain.');
    }
  };

  const handleAddDnsRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDomain) return;
    setSavingRecord(true);
    try {
      await apiRequest(`/stores/${store.id}/domains/${selectedDomain.id}/dns-records`, {
        method: 'POST',
        body: JSON.stringify({
          type: recType,
          name: recName.trim() || '@',
          value: recValue.trim(),
          ttl: Number(recTtl) || 3600,
          priority: recType === 'MX' || recType === 'SRV' ? Number(recPriority) || 10 : undefined,
          proxied: recProxied,
          comment: recComment.trim() || undefined,
        }),
      });
      setRecValue('');
      setRecComment('');
      pushToast('success', `Added ${recType} record for ${recName}.`);
      await loadDomains();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to add DNS record.');
    } finally {
      setSavingRecord(false);
    }
  };

  const handleDeleteDnsRecord = async (recordId: string) => {
    if (!selectedDomain) return;
    try {
      await apiRequest(`/stores/${store.id}/domains/${selectedDomain.id}/dns-records/${recordId}`, {
        method: 'DELETE',
      });
      pushToast('info', 'Removed custom DNS record.');
      await loadDomains();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to delete DNS record.');
    }
  };

  const handleExport = async (format: 'bind' | 'nginx' | 'caddy') => {
    if (!selectedDomain) return;
    try {
      const res = await apiRequest<{ format: string; filename: string; content: string }>(
        `/stores/${store.id}/domains/${selectedDomain.id}/export?format=${format}`,
      );
      setExportModal(res);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const downloadExport = () => {
    if (!exportModal) return;
    const blob = new Blob([exportModal.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportModal.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !payload) {
    return <div className="py-12 text-sm text-[#5C6B7A] dark:text-slate-400">Loading Domains &amp; DNS Studio…</div>;
  }

  const activeGuide =
    payload?.registrarGuides.find((g) => g.id === activeGuideId) ?? payload?.registrarGuides[0] ?? null;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Custom Domains & DNS Zone Manager"
        description="Connect custom apex or subdomain storefronts with cryptographic TXT ownership verification, automated Let's Encrypt / Cloudflare TLS, SPF/DKIM/DMARC email auth, and full custom DNS zone records."
        actions={
          <button
            type="button"
            onClick={() => window.open(getStorefrontLaunchUrl(store.slug), '_blank', 'noopener')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#1C2532] dark:text-slate-200 hover:bg-[#F4F6F9] dark:hover:bg-slate-800"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Open Storefront
          </button>
        }
      />

      {/* Edge Ingress Summary Banner */}
      {payload && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-lg p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5C6B7A] dark:text-slate-400">
                Primary Storefront Domain
              </p>
              <p className="text-sm font-mono-tabular font-bold text-[#1C2532] dark:text-slate-100 truncate mt-0.5">
                {payload.primaryDomain || `/s/${payload.storeSlug}`}
              </p>
            </div>
            <Globe className="w-5 h-5 text-[#1875F0] shrink-0" />
          </div>
          <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-lg p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5C6B7A] dark:text-slate-400">
                Edge CNAME Target (Subdomains)
              </p>
              <p className="text-sm font-mono-tabular font-semibold text-[#1C2532] dark:text-slate-100 truncate mt-0.5">
                {payload.edgeConfig.cnameTarget}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyText('edge_cname', payload.edgeConfig.cnameTarget)}
              className="p-1.5 rounded border border-[#DCE3EC] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800"
              aria-label="Copy edge CNAME"
            >
              {copiedKey === 'edge_cname' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-lg p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5C6B7A] dark:text-slate-400">
                Edge Anycast A Record (Apex)
              </p>
              <p className="text-sm font-mono-tabular font-semibold text-[#1C2532] dark:text-slate-100 truncate mt-0.5">
                {payload.edgeConfig.edgeIpv4}
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyText('edge_ip', payload.edgeConfig.edgeIpv4)}
              className="p-1.5 rounded border border-[#DCE3EC] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800"
              aria-label="Copy edge IPv4"
            >
              {copiedKey === 'edge_ip' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      )}

      {/* Connect New Custom Domain Form */}
      <form
        onSubmit={handleConnectDomain}
        className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#1C2532] dark:text-slate-100">Connect a Custom Domain</h3>
            <p className="text-xs text-[#5C6B7A] dark:text-slate-400">
              Supports root apex domains (e.g. <span className="font-mono-tabular">yourbrand.com</span>) and subdomains (e.g.{' '}
              <span className="font-mono-tabular">shop.yourbrand.com</span>).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2">
            <label htmlFor="dom-host" className="block text-xs font-medium mb-1">
              Domain or Subdomain Hostname
            </label>
            <input
              id="dom-host"
              value={hostname}
              onChange={(e) => setHostname(e.target.value)}
              placeholder="shop.yourbrand.com or yourbrand.com"
              className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="dom-ssl" className="block text-xs font-medium mb-1">
              TLS / SSL Provider
            </label>
            <select
              id="dom-ssl"
              value={sslProvider}
              onChange={(e) => setSslProvider(e.target.value as SslProviderMode)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
            >
              <option value="letsencrypt_auto">Let&apos;s Encrypt (ACME Auto-Renew)</option>
              <option value="cloudflare_proxy">Cloudflare Universal Proxy SSL</option>
              <option value="custom_cert">Custom Uploaded Certificate</option>
            </select>
          </div>
          <div>
            <label htmlFor="dom-redir" className="block text-xs font-medium mb-1">
              Canonical Redirect
            </label>
            <select
              id="dom-redir"
              value={redirectMode}
              onChange={(e) => setRedirectMode(e.target.value as DomainRedirectMode)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
            >
              <option value="none">None (Serve directly)</option>
              <option value="www_to_apex">Redirect www → apex</option>
              <option value="apex_to_www">Redirect apex → www</option>
              <option value="redirect_to_primary">Redirect to primary domain</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="flex flex-wrap items-center gap-5 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={isPrimary} onChange={(e) => setIsPrimary(e.target.checked)} />
              <span>Set as primary storefront domain</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={emailAuthEnabled}
                onChange={(e) => setEmailAuthEnabled(e.target.checked)}
              />
              <span>Include transactional email DNS (SPF, DKIM, DMARC)</span>
            </label>
          </div>
          <button
            type="submit"
            disabled={connecting || !hostname.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#1875F0] hover:bg-[#1261C9] text-white disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" /> {connecting ? 'Connecting…' : 'Connect Domain'}
          </button>
        </div>
      </form>

      {/* Connected Domains List + Inspector */}
      {payload && payload.domains.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
          <Globe className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-[#1C2532] dark:text-slate-100">No custom domains connected yet</p>
          <p className="text-xs text-[#5C6B7A] dark:text-slate-400">
            Add your brand domain above to generate DNS verification records and automatic HTTPS certificates.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Domain Selector List */}
          <div className="lg:col-span-4 space-y-2.5">
            {payload?.domains.map((dom) => {
              const active = selectedDomain?.id === dom.id;
              return (
                <button
                  key={dom.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(dom.id);
                    setLastCheck(null);
                  }}
                  className={`w-full text-left p-4 rounded-xl border transition-colors ${
                    active
                      ? 'bg-[#EFF6FF] dark:bg-blue-950/30 border-[#1875F0]'
                      : 'bg-white dark:bg-slate-900 border-[#DCE3EC] dark:border-slate-800 hover:border-slate-400'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono-tabular text-sm font-bold text-[#1C2532] dark:text-slate-100 truncate">
                        {dom.hostname}
                      </p>
                      <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400 mt-0.5">
                        {dom.domainType === 'apex' ? 'Root Apex' : `Subdomain (${dom.subdomainLabel})`} ·{' '}
                        {dom.sslProvider.replace('_', ' ')}
                      </p>
                    </div>
                    {dom.isPrimary && (
                      <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-[#1875F0] text-white shrink-0">
                        Primary
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                    {dom.verificationStatus === 'verified' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                        <CheckCircle2 className="w-3 h-3" /> Verified
                      </span>
                    ) : dom.verificationStatus === 'mismatch' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 font-semibold">
                        <AlertTriangle className="w-3 h-3" /> DNS Mismatch
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold">
                        <Clock className="w-3 h-3" /> Pending DNS
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-[#5C6B7A] dark:text-slate-400">
                      <Lock className="w-3 h-3" /> {dom.sslStatus === 'active' ? 'TLS Active' : 'TLS Pending'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Selected Domain Detail & DNS Zone */}
          {selectedDomain && (
            <div className="lg:col-span-8 space-y-6">
              {/* Header + Actions */}
              <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-mono-tabular text-lg font-bold text-[#1C2532] dark:text-slate-100">
                        {selectedDomain.hostname}
                      </h3>
                      {selectedDomain.sslStatus === 'active' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          <ShieldCheck className="w-3.5 h-3.5" /> {selectedDomain.sslIssuer || 'TLS 1.3 Active'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#5C6B7A] dark:text-slate-400 mt-1">
                      {lastCheck?.summary ||
                        selectedDomain.lastCheckSummary ||
                        'Configure the DNS records below at your registrar, then verify to activate TLS.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={verifyingId === selectedDomain.id}
                      onClick={() => void handleVerify(selectedDomain, false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#1875F0] hover:bg-[#1261C9] text-white disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${verifyingId === selectedDomain.id ? 'animate-spin' : ''}`} />
                      Verify Live DNS
                    </button>
                    {payload?.sandboxVerificationAllowed && selectedDomain.verificationStatus !== 'verified' && (
                      <button
                        type="button"
                        disabled={verifyingId === selectedDomain.id}
                        onClick={() => void handleVerify(selectedDomain, true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                      >
                        <Sparkles className="w-3.5 h-3.5" /> Sandbox Verify
                      </button>
                    )}
                    {!selectedDomain.isPrimary && (
                      <button
                        type="button"
                        onClick={() => void handleUpdateSettings(selectedDomain, { isPrimary: true })}
                        className="px-3 py-1.5 text-xs font-semibold rounded-md border border-[#DCE3EC] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800"
                      >
                        Set Primary
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDeleteDomain(selectedDomain)}
                      aria-label={`Disconnect ${selectedDomain.hostname}`}
                      className="p-1.5 rounded-md border border-rose-300 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Security & Edge Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[#DCE3EC] dark:border-slate-800 text-xs">
                  <label className="flex items-center justify-between p-2.5 rounded-lg border border-[#DCE3EC] dark:border-slate-800">
                    <span className="font-medium">Force HTTPS (301)</span>
                    <input
                      type="checkbox"
                      checked={selectedDomain.forceHttps}
                      onChange={(e) => void handleUpdateSettings(selectedDomain, { forceHttps: e.target.checked })}
                    />
                  </label>
                  <label className="flex items-center justify-between p-2.5 rounded-lg border border-[#DCE3EC] dark:border-slate-800">
                    <span className="font-medium">HSTS Preload</span>
                    <input
                      type="checkbox"
                      checked={selectedDomain.hstsEnabled}
                      onChange={(e) => void handleUpdateSettings(selectedDomain, { hstsEnabled: e.target.checked })}
                    />
                  </label>
                  <label className="flex items-center justify-between p-2.5 rounded-lg border border-[#DCE3EC] dark:border-slate-800">
                    <span className="font-medium inline-flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5" /> Email Auth (SPF/DKIM)
                    </span>
                    <input
                      type="checkbox"
                      checked={selectedDomain.emailAuthEnabled}
                      onChange={(e) =>
                        void handleUpdateSettings(selectedDomain, { emailAuthEnabled: e.target.checked })
                      }
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[#5C6B7A] dark:text-slate-400">Export Config:</span>
                    {(['bind', 'nginx', 'caddy'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => void handleExport(fmt)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#DCE3EC] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800 font-mono-tabular uppercase text-[11px]"
                      >
                        <Download className="w-3 h-3" /> {fmt}
                      </button>
                    ))}
                  </div>
                  {selectedDomain.domainType === 'apex' && (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-[#5C6B7A] dark:text-slate-400">Apex/WWW Redirect:</span>
                      <select
                        value={selectedDomain.redirectMode}
                        onChange={(e) =>
                          void handleUpdateSettings(selectedDomain, {
                            redirectMode: e.target.value as DomainRedirectMode,
                          })
                        }
                        className="px-2 py-1 rounded border border-[#DCE3EC] dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                      >
                        <option value="none">None</option>
                        <option value="www_to_apex">www → apex</option>
                        <option value="apex_to_www">apex → www</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* Required DNS Records Table */}
              <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#DCE3EC] dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-[#1C2532] dark:text-slate-100">
                      Required Routing &amp; Verification DNS Records
                    </h4>
                    <p className="text-xs text-[#5C6B7A] dark:text-slate-400">
                      Add these records in your DNS provider (Cloudflare, Route 53, GoDaddy, Namecheap).
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] dark:bg-slate-950 text-[#5C6B7A] dark:text-slate-400 border-b border-[#DCE3EC] dark:border-slate-800">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Type</th>
                        <th className="px-4 py-2.5 font-semibold">Host / Name</th>
                        <th className="px-4 py-2.5 font-semibold">Expected Value</th>
                        <th className="px-4 py-2.5 font-semibold">TTL</th>
                        <th className="px-4 py-2.5 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE3EC] dark:divide-slate-800">
                      {selectedDomain.requiredRecords.map((rec) => (
                        <tr key={rec.id} className="align-top">
                          <td className="px-4 py-3 font-mono-tabular font-bold">{rec.type}</td>
                          <td className="px-4 py-3 font-mono-tabular">
                            <div className="flex items-center gap-1.5">
                              <span>{rec.host}</span>
                              <button
                                type="button"
                                onClick={() => copyText(`h_${rec.id}`, rec.host)}
                                className="text-slate-400 hover:text-slate-700"
                                aria-label="Copy host"
                              >
                                {copiedKey === `h_${rec.id}` ? (
                                  <Check className="w-3 h-3 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                            <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400 font-sans mt-0.5">
                              {rec.required ? 'Required' : 'Recommended'}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono-tabular max-w-xs">
                            <div className="flex items-start gap-1.5">
                              <span className="break-all">{rec.expectedValue}</span>
                              <button
                                type="button"
                                onClick={() => copyText(`v_${rec.id}`, rec.expectedValue)}
                                className="text-slate-400 hover:text-slate-700 shrink-0 mt-0.5"
                                aria-label="Copy value"
                              >
                                {copiedKey === `v_${rec.id}` ? (
                                  <Check className="w-3 h-3 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                            <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400 font-sans mt-0.5">{rec.note}</p>
                            {rec.status === 'mismatch' && rec.observedValues.length > 0 && (
                              <p className="text-[11px] text-rose-600 mt-1">
                                Observed: {rec.observedValues.join(', ')}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular">{rec.ttl}</td>
                          <td className="px-4 py-3">
                            {rec.status === 'verified' ? (
                              <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                              </span>
                            ) : rec.status === 'mismatch' ? (
                              <span className="inline-flex items-center gap-1 text-rose-600 font-semibold">
                                <AlertTriangle className="w-3.5 h-3.5" /> Mismatch
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-amber-600 font-semibold">
                                <Clock className="w-3.5 h-3.5" /> Pending
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Custom DNS Zone Records (MX, TXT, CNAME, A, AAAA, CAA, SRV) */}
              <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-[#1C2532] dark:text-slate-100 flex items-center gap-1.5">
                      <Server className="w-4 h-4 text-[#1875F0]" /> Custom DNS Zone Records
                    </h4>
                    <p className="text-xs text-[#5C6B7A] dark:text-slate-400">
                      Manage custom MX, TXT, CNAME, A, AAAA, CAA, and SRV records exported in your BIND zone file.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {DNS_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setRecType(preset.type);
                          setRecName(preset.name);
                          setRecValue(preset.value);
                          setRecTtl(String(preset.ttl));
                          if (preset.priority !== undefined) setRecPriority(String(preset.priority));
                          setRecComment(preset.comment);
                        }}
                        className="px-2 py-1 text-[11px] font-medium rounded border border-[#DCE3EC] dark:border-slate-700 hover:bg-[#F4F6F9] dark:hover:bg-slate-800"
                      >
                        + {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <form onSubmit={handleAddDnsRecord} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-2">
                    <label htmlFor="dns-type" className="block text-[11px] font-medium mb-1">Type</label>
                    <select
                      id="dns-type"
                      value={recType}
                      onChange={(e) => setRecType(e.target.value as DnsRecordType)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                    >
                      {(['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'CAA', 'SRV'] as const).map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="dns-name" className="block text-[11px] font-medium mb-1">Name / Host</label>
                    <input
                      id="dns-name"
                      value={recName}
                      onChange={(e) => setRecName(e.target.value)}
                      placeholder="@ or sub"
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label htmlFor="dns-val" className="block text-[11px] font-medium mb-1">Value / Target</label>
                    <input
                      id="dns-val"
                      required
                      value={recValue}
                      onChange={(e) => setRecValue(e.target.value)}
                      placeholder="Target IP, hostname, or TXT string"
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="dns-ttl" className="block text-[11px] font-medium mb-1">
                      {recType === 'MX' || recType === 'SRV' ? 'TTL / Priority' : 'TTL (sec)'}
                    </label>
                    <div className="flex gap-1">
                      <input
                        id="dns-ttl"
                        type="number"
                        value={recTtl}
                        onChange={(e) => setRecTtl(e.target.value)}
                        className="w-full px-2 py-1.5 text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                      />
                      {(recType === 'MX' || recType === 'SRV') && (
                        <input
                          aria-label="Priority"
                          type="number"
                          value={recPriority}
                          onChange={(e) => setRecPriority(e.target.value)}
                          className="w-14 px-2 py-1.5 text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                        />
                      )}
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={savingRecord || !recValue.trim()}
                      className="w-full py-1.5 px-3 text-xs font-semibold rounded-md bg-[#1875F0] hover:bg-[#1261C9] text-white disabled:opacity-50"
                    >
                      {savingRecord ? 'Adding…' : 'Add Record'}
                    </button>
                  </div>
                </form>

                {selectedDomain.customDnsRecords.length > 0 && (
                  <div className="overflow-x-auto border border-[#DCE3EC] dark:border-slate-800 rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F8FAFC] dark:bg-slate-950 text-[#5C6B7A] dark:text-slate-400 border-b border-[#DCE3EC] dark:border-slate-800">
                        <tr>
                          <th className="px-3 py-2">Type</th>
                          <th className="px-3 py-2">Name</th>
                          <th className="px-3 py-2">Value</th>
                          <th className="px-3 py-2">TTL</th>
                          <th className="px-3 py-2">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#DCE3EC] dark:divide-slate-800">
                        {selectedDomain.customDnsRecords.map((r) => (
                          <tr key={r.id}>
                            <td className="px-3 py-2 font-mono-tabular font-bold">{r.type}</td>
                            <td className="px-3 py-2 font-mono-tabular">{r.name}</td>
                            <td className="px-3 py-2 font-mono-tabular break-all">
                              {r.priority !== undefined ? `${r.priority} ` : ''}
                              {r.value}
                              {r.comment && <span className="block text-[11px] font-sans text-[#5C6B7A]">{r.comment}</span>}
                            </td>
                            <td className="px-3 py-2 font-mono-tabular">{r.ttl}</td>
                            <td className="px-3 py-2">
                              <button
                                type="button"
                                onClick={() => void handleDeleteDnsRecord(r.id)}
                                className="text-rose-600 hover:underline text-xs"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Registrar Step-by-Step Guides */}
              {payload?.registrarGuides && (
                <div className="bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-xl p-5 space-y-3">
                  <h4 className="text-sm font-bold text-[#1C2532] dark:text-slate-100">
                    DNS Provider Setup Guides
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {payload.registrarGuides.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setActiveGuideId(g.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition ${
                          activeGuide?.id === g.id
                            ? 'bg-[#1875F0] text-white'
                            : 'border border-[#DCE3EC] dark:border-slate-700 text-[#5C6B7A] dark:text-slate-300 hover:bg-[#F4F6F9] dark:hover:bg-slate-800'
                        }`}
                      >
                        {g.name}
                      </button>
                    ))}
                  </div>
                  {activeGuide && (
                    <div className="p-4 rounded-lg bg-[#F8FAFC] dark:bg-slate-950 border border-[#DCE3EC] dark:border-slate-800 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#1C2532] dark:text-slate-100">
                          Path: <span className="font-mono-tabular font-normal">{activeGuide.dnsPanelPath}</span>
                        </span>
                        <span className="text-[#5C6B7A] dark:text-slate-400">
                          Typical propagation: <strong>{activeGuide.propagationWindow}</strong>
                        </span>
                      </div>
                      <ol className="list-decimal list-inside space-y-1 text-[#3B4859] dark:text-slate-300">
                        {activeGuide.steps.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ol>
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 pt-1">
                        Note: {activeGuide.proxyNote}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Export Config Modal */}
      {exportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-xl overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-[#DCE3EC] dark:border-slate-800 flex items-center justify-between">
              <h4 className="text-sm font-bold font-mono-tabular">{exportModal.filename}</h4>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText('export_cfg', exportModal.content)}
                  className="px-2.5 py-1 text-xs font-semibold rounded border border-[#DCE3EC] dark:border-slate-700"
                >
                  {copiedKey === 'export_cfg' ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={downloadExport}
                  className="px-2.5 py-1 text-xs font-semibold rounded bg-[#1875F0] text-white"
                >
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => setExportModal(null)}
                  className="px-2.5 py-1 text-xs font-semibold rounded border border-[#DCE3EC] dark:border-slate-700"
                >
                  Close
                </button>
              </div>
            </div>
            <pre className="p-4 text-xs font-mono-tabular overflow-auto max-h-[60vh] bg-slate-950 text-slate-100">
              {exportModal.content}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

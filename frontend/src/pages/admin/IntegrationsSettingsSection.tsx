import {
  BookOpen,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  Globe,
  Key,
  Play,
  Plus,
  ShieldAlert,
  Trash2,
  Webhook,
  Zap,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Modal, SectionHeader, StatusText } from '../../components/ui/Primitives';
import { VaultSecretEditor } from '../../components/ui/VaultSecretEditor';
import { apiRequest } from '../../lib/api';
import { formatMoney } from '../../../../shared/commerce-engine';
import { APP_IDENTITY } from '../../../../shared/constants';
import type {
  ApiKeyRecord,
  AutomationExecutionLog,
  AutomationRule,
  CurrencyRate,
  PaymentGatewayConfig,
  SalesChannelAdapter,
  ShippingZone,
  Store,
  TaxRule,
  WebhookSubscription,
} from '../../../../shared/types';
import { useAppStore } from '../../store/useAppStore';

interface GatewaySetupGuide {
  provider: PaymentGatewayConfig['provider'];
  docsUrl: string;
  callbackPath: string;
  envStatus: { key: string; configured: boolean; description: string }[];
  steps: string[];
}

interface IntegrationsPayload {
  vaultEnabled?: boolean;
  paymentGateways: (PaymentGatewayConfig & { vaultConfigured?: boolean })[];
  gatewayGuides?: Record<string, GatewaySetupGuide>;
  shippingZones: ShippingZone[];
  taxRules: TaxRule[];
  salesChannels: SalesChannelAdapter[];
  apiKeys: ApiKeyRecord[];
  webhooks: WebhookSubscription[];
  automationRules: AutomationRule[];
  automationLogs: AutomationExecutionLog[];
  currencies: CurrencyRate[];
}

const PROVIDER_META: Record<
  PaymentGatewayConfig['provider'],
  { accent: string; monogram: string; subtitle: string }
> = {
  phonepe: {
    accent: 'bg-[#5F259F] text-white',
    monogram: 'Pe',
    subtitle: 'UPI Intent, QR, Cards & Wallets · INR · X-VERIFY SHA-256 signing',
  },
  paytm: {
    accent: 'bg-[#00BAF2] text-slate-950',
    monogram: 'Pm',
    subtitle: 'Paytm UPI, Wallet, Postpaid & Cards · INR · HMAC-SHA256 checksum',
  },
  razorpay: {
    accent: 'bg-[#0C2451] text-white',
    monogram: 'Rz',
    subtitle: 'UPI, NetBanking, Cards & EMI · INR / Multi-currency',
  },
  stripe: {
    accent: 'bg-[#635BFF] text-white',
    monogram: 'St',
    subtitle: 'Global Cards, Apple Pay & Google Pay · 135+ currencies',
  },
  paypal: {
    accent: 'bg-[#003087] text-white',
    monogram: 'PP',
    subtitle: 'PayPal Express & Pay Later · Global checkout',
  },
  bank_transfer: {
    accent: 'bg-slate-700 text-white',
    monogram: 'BT',
    subtitle: 'Manual NEFT / IMPS / Wire transfer instructions at checkout',
  },
  cod: {
    accent: 'bg-emerald-700 text-white',
    monogram: 'CO',
    subtitle: 'Pay cash or UPI on doorstep delivery',
  },
};

export function IntegrationsAutomationSection({ store }: { store: Store }) {
  const { pushToast, setView } = useAppStore();
  const [data, setData] = useState<IntegrationsPayload | null>(null);
  const [tab, setTab] = useState<'payments' | 'channels' | 'api' | 'automations'>('payments');
  const [guideProvider, setGuideProvider] = useState<PaymentGatewayConfig['provider'] | null>(null);
  const [vaultGatewayProvider, setVaultGatewayProvider] = useState<string | null>(null);
  const [thirdPartyVault, setThirdPartyVault] = useState<{
    enabled: boolean;
    thirdPartyIntegrations: {
      id: string;
      label: string;
      description: string;
      vaultConfigured: boolean;
      keys: { key: string; label: string; secret: boolean; configuredInVault: boolean; configuredInEnv: boolean }[];
    }[];
  } | null>(null);

  const [showZoneForm, setShowZoneForm] = useState(false);
  const [zoneName, setZoneName] = useState('');
  const [zoneCountries, setZoneCountries] = useState('IN');
  const [zoneMethod, setZoneMethod] = useState('Shiprocket Standard Courier');
  const [zoneRate, setZoneRate] = useState('5');
  const [zoneFreeOver, setZoneFreeOver] = useState('100');
  const [zoneDays, setZoneDays] = useState('2–4 business days');

  const [showTaxForm, setShowTaxForm] = useState(false);
  const [taxName, setTaxName] = useState('');
  const [taxCountry, setTaxCountry] = useState('IN');
  const [taxRegion, setTaxRegion] = useState('*');
  const [taxRate, setTaxRate] = useState('18');
  const [taxShipping, setTaxShipping] = useState(false);

  const [keyModal, setKeyModal] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [createdKeyOnce, setCreatedKeyOnce] = useState('');

  const [whModal, setWhModal] = useState(false);
  const [whUrl, setWhUrl] = useState('');

  const [autoModal, setAutoModal] = useState(false);
  const [autoName, setAutoName] = useState('');
  const [autoTrigger, setAutoTrigger] = useState<AutomationRule['trigger']>('order.created');
  const [autoVal, setAutoVal] = useState('300');
  const [autoAction, setAutoAction] = useState<AutomationRule['actionType']>('notify_staff');

  const load = async () => {
    const res = await apiRequest<IntegrationsPayload>(`/stores/${store.id}/growth/integrations`);
    setData(res);
    if (res.vaultEnabled) {
      apiRequest<typeof thirdPartyVault>(`/stores/${store.id}/vault/status`)
        .then((v) => setThirdPartyVault(v))
        .catch(() => undefined);
    } else {
      setThirdPartyVault(null);
    }
  };

  useEffect(() => {
    load();
  }, [store.id]);

  const toggleGateway = async (g: PaymentGatewayConfig) => {
    try {
      await apiRequest(`/stores/${store.id}/growth/payments/${g.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !g.enabled }),
      });
      pushToast('success', `${g.label} ${!g.enabled ? 'enabled' : 'disabled'}.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to update gateway.');
    }
  };

  const [testingId, setTestingId] = useState<string | null>(null);

  const handleTestGateway = async (g: PaymentGatewayConfig) => {
    setTestingId(g.id);
    try {
      const res = await apiRequest<{ ok: boolean; detail: string }>(`/stores/${store.id}/growth/gateways/${g.id}/test`, {
        method: 'POST',
      });
      pushToast(res.ok ? 'success' : 'error', res.detail);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gateway key test failed.');
    } finally {
      setTestingId(null);
    }
  };

  const handleTestIntegration = async (providerId: string) => {
    setTestingId(providerId);
    try {
      const res = await apiRequest<{ ok: boolean; detail: string }>(`/stores/${store.id}/growth/integrations/${providerId}/test`, {
        method: 'POST',
      });
      pushToast(res.ok ? 'success' : 'error', res.detail);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Integration test failed.');
    } finally {
      setTestingId(null);
    }
  };

  const handleTestWebhook = async (webhookId: string) => {
    setTestingId(webhookId);
    try {
      const res = await apiRequest<{ ok: boolean; detail: string }>(`/stores/${store.id}/growth/webhooks/${webhookId}/test`, {
        method: 'POST',
      });
      pushToast(res.ok ? 'success' : 'error', res.detail);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Webhook test failed.');
    } finally {
      setTestingId(null);
    }
  };

  const setGatewayMode = async (g: PaymentGatewayConfig, mode: 'sandbox' | 'live') => {
    if (g.mode === mode) return;
    try {
      await apiRequest(`/stores/${store.id}/growth/payments/${g.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ mode }),
      });
      pushToast('success', `${g.label} switched to ${mode.toUpperCase()} mode.`);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to switch gateway mode.');
      if (mode === 'live') {
        setGuideProvider(g.provider);
      }
    }
  };

  const addShippingZone = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/stores/${store.id}/growth/shipping-zones`, {
        method: 'POST',
        body: JSON.stringify({
          name: zoneName,
          countries: zoneCountries.split(',').map((c) => c.trim()).filter(Boolean),
          methodName: zoneMethod,
          methodType: 'flat',
          rate: Number(zoneRate) || 0,
          freeOver: Number(zoneFreeOver) || undefined,
          estimatedDays: zoneDays,
        }),
      });
      pushToast('success', `Shipping zone "${zoneName}" created.`);
      setZoneName('');
      setShowZoneForm(false);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to create shipping zone.');
    }
  };

  const deleteShippingZone = async (zoneId: string) => {
    try {
      await apiRequest(`/stores/${store.id}/growth/shipping-zones/${zoneId}`, { method: 'DELETE' });
      pushToast('info', 'Shipping zone removed.');
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to delete zone.');
    }
  };

  const addTaxRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/stores/${store.id}/growth/tax-rules`, {
        method: 'POST',
        body: JSON.stringify({
          name: taxName,
          country: taxCountry,
          region: taxRegion,
          ratePercent: Number(taxRate) || 0,
          appliesToShipping: taxShipping,
        }),
      });
      pushToast('success', `Tax rule "${taxName}" added.`);
      setTaxName('');
      setShowTaxForm(false);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to create tax rule.');
    }
  };

  const toggleTaxRule = async (t: TaxRule) => {
    try {
      await apiRequest(`/stores/${store.id}/growth/tax-rules/${t.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !t.active }),
      });
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to update tax rule.');
    }
  };

  const deleteTaxRule = async (taxId: string) => {
    try {
      await apiRequest(`/stores/${store.id}/growth/tax-rules/${taxId}`, { method: 'DELETE' });
      pushToast('info', 'Tax rule deleted.');
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to delete tax rule.');
    }
  };

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      pushToast('success', `${label} copied to clipboard.`);
    } catch {
      pushToast('info', value);
    }
  };

  const createKey = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ plainKeyOnce: string }>(`/stores/${store.id}/growth/api-keys`, {
        method: 'POST',
        body: JSON.stringify({ name: newKeyName, scopes: ['products:read', 'orders:write', 'inventory:read'] }),
      });
      setCreatedKeyOnce(res.plainKeyOnce);
      setNewKeyName('');
      pushToast('success', 'Scoped API key generated.');
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to create API key.');
    }
  };

  const revokeKey = async (id: string) => {
    await apiRequest(`/stores/${store.id}/growth/api-keys/${id}`, { method: 'DELETE' });
    pushToast('info', 'API key revoked.');
    await load();
  };

  const createWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/stores/${store.id}/growth/webhooks`, {
        method: 'POST',
        body: JSON.stringify({ url: whUrl, events: ['order.created', 'order.shipped', 'inventory.low'] }),
      });
      setWhModal(false);
      setWhUrl('');
      pushToast('success', 'Signed webhook subscription added.');
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Invalid webhook endpoint.');
    }
  };

  const createRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/stores/${store.id}/growth/automations`, {
        method: 'POST',
        body: JSON.stringify({
          name: autoName,
          trigger: autoTrigger,
          conditionField: autoTrigger === 'inventory.low' ? 'stock' : 'total',
          conditionOperator: autoTrigger === 'inventory.low' ? 'lte' : 'gte',
          conditionValue: autoVal,
          actionType: autoAction,
          actionConfig: store.email,
        }),
      });
      setAutoModal(false);
      setAutoName('');
      pushToast('success', 'Workflow automation rule created.');
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to save rule.');
    }
  };

  const testRule = async (rule: AutomationRule) => {
    try {
      const res = await apiRequest<{ log: AutomationExecutionLog }>(
        `/stores/${store.id}/growth/automations/${rule.id}/test`,
        { method: 'POST' },
      );
      pushToast('success', res.log.detail);
      await load();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Test run failed.');
    }
  };

  if (!data) return <div className="h-48 rounded-lg bg-slate-200/70 dark:bg-slate-800 animate-pulse" />;

  const activeGuide = guideProvider ? data.gatewayGuides?.[guideProvider] : null;
  const activeGuideGateway = guideProvider
    ? data.paymentGateways.find((g) => g.provider === guideProvider)
    : null;

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Payments, Channels, Headless API & Automation"
        description="Configure PhonePe, Paytm, Razorpay, Stripe & PayPal adapters, India GST & shipping zones, external marketplaces, API keys, and workflow automations."
      />

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg w-fit text-xs font-medium flex-wrap">
        {[
          { id: 'payments', label: 'Payments, Shipping & Tax' },
          { id: 'channels', label: 'Sales Channels & Marketplaces' },
          { id: 'api', label: 'Headless API & Webhooks' },
          { id: 'automations', label: `Workflow Automations (${data.automationRules.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3 py-1 rounded-md whitespace-nowrap ${
              tab === t.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'payments' && (
        <div className="space-y-6">
          {/* Quick Guide Banner for PhonePe & Paytm */}
          <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                How to Enable PhonePe & Paytm (INR / UPI Gateways)
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Both gateways are ready to test immediately in <strong>Sandbox</strong> mode. To accept real INR settlements in <strong>Live</strong> mode, add your merchant credentials to server environment variables (<code className="font-mono-tabular">PHONEPE_MERCHANT_ID</code> / <code className="font-mono-tabular">PHONEPE_SALT_KEY</code> or <code className="font-mono-tabular">PAYTM_MID</code> / <code className="font-mono-tabular">PAYTM_MERCHANT_KEY</code>) and switch the mode toggle below to Live.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setGuideProvider('phonepe')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#5F259F] hover:bg-[#4e1d84] text-white rounded-md"
              >
                <BookOpen className="w-3.5 h-3.5" />
                PhonePe Setup Guide
              </button>
              <button
                type="button"
                onClick={() => setGuideProvider('paytm')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#00BAF2] hover:bg-[#00a2d4] text-slate-950 rounded-md"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Paytm Setup Guide
              </button>
            </div>
          </div>

          {/* Payment Gateways List */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800">
            <div className="px-4 py-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">
                Payment Provider Adapters (API Secrets Stay Strictly Server-Side)
              </span>
              <span className="text-xs font-mono-tabular text-slate-400">
                {data.paymentGateways.filter((g) => g.enabled).length} of {data.paymentGateways.length} active
              </span>
            </div>

            {data.paymentGateways.map((g) => {
              const meta = PROVIDER_META[g.provider] ?? {
                accent: 'bg-slate-800 text-white',
                monogram: g.provider.slice(0, 2).toUpperCase(),
                subtitle: '',
              };
              const isOnlineGateway = g.requiredEnvVars.length > 0;
              const guideEnvFields = (data.gatewayGuides?.[g.provider]?.envStatus ?? g.requiredEnvVars.map((k) => ({ key: k, description: k }))).map((item) => ({
                key: item.key,
                description: item.description,
                secret: !item.key.endsWith('_ENV') && !item.key.endsWith('_WEBSITE') && !item.key.endsWith('_SALT_INDEX'),
              }));
              return (
                <div key={g.id} className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-md shrink-0 flex items-center justify-center text-xs font-bold tracking-tight ${meta.accent}`}
                    >
                      {meta.monogram}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{g.label}</p>
                        {g.supportedCurrencies && g.supportedCurrencies.length > 0 && (
                          <span className="text-[11px] font-mono-tabular text-slate-500">
                            [{g.supportedCurrencies.join(', ')}]
                          </span>
                        )}
                      </div>
                      {meta.subtitle && <p className="text-xs text-slate-500 mt-0.5">{meta.subtitle}</p>}
                      <p className="text-xs mt-1 flex items-center gap-1.5 flex-wrap">
                        {isOnlineGateway ? (
                          g.credentialsConfigured ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Server credentials detected — Live ready
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                              <ShieldAlert className="w-3.5 h-3.5" />
                              Sandbox ready · Add <code className="font-mono-tabular">{g.requiredEnvVars.slice(0, 2).join(', ')}</code> in server env for Live
                            </span>
                          )
                        ) : (
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium">Offline method ready</span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {isOnlineGateway && (
                      <>
                        <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
                          <button
                            type="button"
                            onClick={() => setGatewayMode(g, 'sandbox')}
                            className={`px-2.5 py-1 font-medium ${
                              g.mode === 'sandbox'
                                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            Sandbox
                          </button>
                          <button
                            type="button"
                            onClick={() => setGatewayMode(g, 'live')}
                            className={`px-2.5 py-1 font-medium ${
                              g.mode === 'live'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            Live
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setGuideProvider(g.provider)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          How to Enable
                        </button>
                        {data.vaultEnabled && (
                          <button
                            type="button"
                            onClick={() => setVaultGatewayProvider((prev) => (prev === g.provider ? null : g.provider))}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-blue-300 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 rounded-md hover:bg-blue-100/80 dark:hover:bg-blue-900/40 text-blue-700 dark:text-blue-300"
                          >
                            <Key className="w-3.5 h-3.5" />
                            {vaultGatewayProvider === g.provider ? 'Hide Vault' : 'Vault Secrets'}
                          </button>
                        )}
                      </>
                    )}
                    <button
                      type="button"
                      disabled={testingId === g.id}
                      onClick={() => void handleTestGateway(g)}
                      className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                    >
                      {testingId === g.id ? 'Testing…' : 'Test Keys'}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleGateway(g)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md border ${
                        g.enabled
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {g.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>
                  </div>
                  {data.vaultEnabled && isOnlineGateway && vaultGatewayProvider === g.provider && (
                    <VaultSecretEditor
                      storeId={store.id}
                      category="payments"
                      provider={g.provider}
                      title={`${g.label} — HashiCorp Vault Credentials`}
                      fields={guideEnvFields}
                      onSaved={() => void load()}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Shipping Zones & Tax Rules */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Shipping Zones & Carrier Adapters</h3>
                <button
                  type="button"
                  onClick={() => setShowZoneForm((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Zone
                </button>
              </div>

              {showZoneForm && (
                <form onSubmit={addShippingZone} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg space-y-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      value={zoneName}
                      onChange={(e) => setZoneName(e.target.value)}
                      placeholder="Zone Name (e.g. India Metro)"
                      className="px-2.5 py-1.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                    />
                    <input
                      required
                      value={zoneCountries}
                      onChange={(e) => setZoneCountries(e.target.value)}
                      placeholder="Country Codes (IN, AE, SG)"
                      className="px-2.5 py-1.5 font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      required
                      value={zoneMethod}
                      onChange={(e) => setZoneMethod(e.target.value)}
                      placeholder="Carrier / Method"
                      className="col-span-2 px-2.5 py-1.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={zoneRate}
                      onChange={(e) => setZoneRate(e.target.value)}
                      placeholder="Rate (USD base)"
                      className="px-2.5 py-1.5 font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      value={zoneFreeOver}
                      onChange={(e) => setZoneFreeOver(e.target.value)}
                      placeholder="Free shipping over (USD)"
                      className="px-2.5 py-1.5 font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                    />
                    <input
                      value={zoneDays}
                      onChange={(e) => setZoneDays(e.target.value)}
                      placeholder="ETA (e.g. 2–4 days)"
                      className="px-2.5 py-1.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setShowZoneForm(false)} className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded">
                      Cancel
                    </button>
                    <button type="submit" className="px-3 py-1 bg-blue-600 text-white rounded font-medium">
                      Save Zone
                    </button>
                  </div>
                </form>
              )}

              {data.shippingZones.map((z) => (
                <div key={z.id} className="pb-3 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {z.name} ({z.countries.join(', ')})
                    </p>
                    <button
                      type="button"
                      onClick={() => deleteShippingZone(z.id)}
                      aria-label={`Delete shipping zone ${z.name}`}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-500">
                    {z.methods.map((m) => (
                      <li key={m.id} className="flex justify-between">
                        <span>
                          {m.name} ({m.carrierAdapter || 'manual'}) · {m.estimatedDays}
                        </span>
                        <span className="font-mono-tabular">
                          {m.type === 'local_pickup' ? 'Free' : formatMoney(m.rate, 'USD')}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">
                  Tax & GST Rules ({store.taxInclusivePricing ? 'Tax-Inclusive' : 'Tax-Exclusive'})
                </h3>
                <button
                  type="button"
                  onClick={() => setShowTaxForm((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Tax Rule
                </button>
              </div>

              {showTaxForm && (
                <form onSubmit={addTaxRule} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg space-y-2.5 text-xs">
                  <input
                    required
                    value={taxName}
                    onChange={(e) => setTaxName(e.target.value)}
                    placeholder="Rule Name (e.g. India GST 12% Apparel)"
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      required
                      value={taxCountry}
                      onChange={(e) => setTaxCountry(e.target.value.toUpperCase())}
                      placeholder="Country (IN)"
                      className="px-2.5 py-1.5 font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                    />
                    <input
                      value={taxRegion}
                      onChange={(e) => setTaxRegion(e.target.value.toUpperCase())}
                      placeholder="Region (* or MH)"
                      className="px-2.5 py-1.5 font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                    />
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="60"
                      required
                      value={taxRate}
                      onChange={(e) => setTaxRate(e.target.value)}
                      placeholder="Rate %"
                      className="px-2.5 py-1.5 font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <input type="checkbox" checked={taxShipping} onChange={(e) => setTaxShipping(e.target.checked)} />
                      Tax applies to shipping
                    </label>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setShowTaxForm(false)} className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded">
                        Cancel
                      </button>
                      <button type="submit" className="px-3 py-1 bg-blue-600 text-white rounded font-medium">
                        Save Rule
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {data.taxRules.map((t) => (
                  <div key={t.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-slate-800 dark:text-slate-200">{t.name}</p>
                      <p className="text-slate-500">
                        {t.country}/{t.region} · {t.appliesToShipping ? 'Includes shipping' : 'Goods only'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-tabular font-semibold">{t.ratePercent}%</span>
                      <button
                        type="button"
                        onClick={() => toggleTaxRule(t)}
                        className={`px-2 py-0.5 rounded border text-[11px] ${
                          t.active
                            ? 'border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-400'
                            : 'border-slate-300 text-slate-500 dark:border-slate-700'
                        }`}
                      >
                        {t.active ? 'Active' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTaxRule(t.id)}
                        aria-label={`Delete tax rule ${t.name}`}
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'channels' && (
        <div className="space-y-4">
          <div className="p-4 bg-[#EEF5FF] dark:bg-blue-950/30 border border-[#C6DEFF] dark:border-blue-900/60 rounded-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[#1C2532] dark:text-white">
                22 Native Marketplace & Logistics Connectors Built-In
              </p>
              <p className="text-xs text-[#4A5B6E] dark:text-slate-300 mt-0.5">
                Manage Amazon, Flipkart, Snapdeal, Myntra, Nykaa, IndiaMART, eBay, Shiprocket, Delhivery, DHL, Blue Dart, FedEx, Xpressbees, Shadowfax & India Post in one workspace.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setView({ name: 'admin', section: 'connectors' })}
              className="px-4 py-2 text-xs font-semibold rounded-md bg-[#1875F0] hover:bg-[#1261C9] text-white shrink-0 whitespace-nowrap"
            >
              Open Marketplaces & Logistics Hub
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.salesChannels.map((ch) => (
              <div key={ch.id} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Globe className="w-4 h-4 text-blue-600" />
                    {ch.name}
                  </p>
                  <StatusText label={ch.status} tone={ch.status === 'connected' ? 'success' : 'warning'} />
                </div>
                {ch.status === 'connected' ? (
                  <p className="text-xs text-slate-500">
                    {ch.syncedProductCount} catalog items synchronized · Last sync {ch.lastSyncAt?.slice(0, 16).replace('T', ' ')}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500">
                    Adapter ready. Configure external credentials (<code className="font-mono-tabular">{ch.requiredCredentials.join(', ')}</code>) to activate catalog & order sync.
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'api' && (
        <div className="space-y-5">
          {data.vaultEnabled && thirdPartyVault && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Third-Party Integrations (HashiCorp Vault)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Manage Gemini AI, Transactional Email (SMTP), and Webhook Signing secrets isolated per tenant and store in HashiCorp Vault.
                </p>
              </div>
              <div className="space-y-4">
                {thirdPartyVault.thirdPartyIntegrations.map((item) => (
                  <div key={item.id} className="space-y-2">
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={testingId === item.id}
                        onClick={() => void handleTestIntegration(item.id)}
                        className="px-3 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                      >
                        {testingId === item.id ? 'Testing…' : `Test ${item.label}`}
                      </button>
                    </div>
                    <VaultSecretEditor
                      storeId={store.id}
                      category="integrations"
                      provider={item.id}
                      title={`${item.label} — ${item.description}`}
                      fields={item.keys.map((k) => ({
                        key: k.key,
                        label: k.label,
                        secret: k.secret,
                      }))}
                      onSaved={() => void load()}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Integration Key &amp; Connection Diagnostics</h3>
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'smtp', label: 'Test SMTP Email' },
                { id: 'gemini_ai', label: 'Test Gemini AI Key' },
                { id: 'webhook_signing', label: 'Test Webhook Signing' },
              ].map((diag) => (
                <button
                  key={diag.id}
                  type="button"
                  disabled={testingId === diag.id}
                  onClick={() => void handleTestIntegration(diag.id)}
                  className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  {testingId === diag.id ? 'Testing…' : diag.label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-4 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono-tabular space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-semibold">
                <Code2 className="w-4 h-4 text-blue-400" /> Embedded Storefront Widget & Headless Endpoint
              </span>
              <a href={`${APP_IDENTITY.API_BASE_PATH}/platform/openapi`} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline">
                OpenAPI 3.1 JSON →
              </a>
            </div>
            <p className="text-slate-400">
              GET {APP_IDENTITY.API_BASE_PATH}/storefront/{store.slug} · POST {APP_IDENTITY.API_BASE_PATH}/storefront/{store.slug}/checkout
            </p>
            <code className="block p-2.5 bg-slate-950 rounded border border-slate-800 overflow-x-auto">
              {`<script src="${window.location.origin}/embed.js" data-storevize-store="${store.slug}" async></script>`}
            </code>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Key className="w-4 h-4 text-blue-600" /> Scoped API Keys
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCreatedKeyOnce('');
                  setKeyModal(true);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-md"
              >
                <Plus className="w-3.5 h-3.5" /> Generate Key
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {data.apiKeys.map((k) => (
                <div key={k.id} className="py-2.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{k.name}</p>
                    <p className="font-mono-tabular text-slate-500">
                      {k.prefix}•••• · {k.scopes.join(', ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => revokeKey(k.id)}
                    aria-label={`Revoke ${k.name}`}
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Webhook className="w-4 h-4 text-blue-600" /> Signed Webhook Subscriptions
              </h3>
              <button
                type="button"
                onClick={() => setWhModal(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md"
              >
                <Plus className="w-3.5 h-3.5" /> Add Endpoint
              </button>
            </div>
            {data.webhooks.map((w) => (
              <div key={w.id} className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tabular font-medium text-slate-900 dark:text-white truncate">{w.url}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono-tabular text-slate-500">{w.signingSecretHint}</span>
                    <button
                      type="button"
                      disabled={testingId === w.id}
                      onClick={() => void handleTestWebhook(w.id)}
                      className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                    >
                      {testingId === w.id ? 'Pinging…' : 'Test Ping'}
                    </button>
                  </div>
                </div>
                <p className="text-slate-500">
                  Events: {w.events.join(', ')} · {w.deliveries.length} logged deliveries
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'automations' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setAutoModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-md"
            >
              <Zap className="w-3.5 h-3.5" /> New Workflow Rule
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.automationRules.map((r) => (
              <div key={r.id} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">{r.name}</p>
                  <button
                    type="button"
                    onClick={() => testRule(r)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded"
                  >
                    <Play className="w-3 h-3" /> Test Run
                  </button>
                </div>
                <p className="text-xs font-mono-tabular text-slate-500">
                  WHEN {r.trigger} IF {r.conditionField} {r.conditionOperator} {r.conditionValue} → {r.actionType} ({r.actionConfig})
                </p>
                <p className="text-xs text-slate-500">Executions: {r.runCount}</p>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
            <h3 className="text-xs font-semibold text-slate-500 mb-2">Execution History</h3>
            <div className="space-y-2 text-xs">
              {data.automationLogs.map((l) => (
                <div key={l.id} className="flex items-center justify-between gap-4 py-1.5 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                  <span>
                    <strong className="font-medium">{l.ruleName}:</strong> {l.detail}
                  </span>
                  <span className="font-mono-tabular text-slate-400 shrink-0">{l.at.slice(0, 16).replace('T', ' ')}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Payment Gateway Setup Guide Modal */}
      <Modal
        open={Boolean(guideProvider && activeGuide)}
        title={activeGuideGateway ? `How to Enable ${activeGuideGateway.label}` : 'Payment Gateway Setup Guide'}
        onClose={() => setGuideProvider(null)}
        maxWidth="max-w-2xl"
      >
        {activeGuide && activeGuideGateway && (
          <div className="space-y-5 text-xs">
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-sm text-slate-900 dark:text-white">{activeGuideGateway.label}</p>
                <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                  Status: <strong>{activeGuideGateway.enabled ? 'Enabled' : 'Disabled'}</strong> · Active Mode:{' '}
                  <strong className="uppercase">{activeGuideGateway.mode}</strong>
                </p>
              </div>
              <a
                href={activeGuide.docsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 font-medium text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 rounded-md hover:bg-blue-50 dark:hover:bg-blue-950/30"
              >
                Official Developer Docs
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-slate-800 dark:text-slate-200">Step-by-Step Activation</p>
              <ol className="space-y-2 text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeGuide.steps.map((step, i) => (
                  <li key={i} className="p-2.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md">
                    {step}
                  </li>
                ))}
              </ol>
            </div>

            {activeGuide.envStatus.length > 0 && (
              <div className="space-y-2">
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  Server Environment Variables (.env or Hosting Secrets)
                </p>
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800">
                  {activeGuide.envStatus.map((env) => (
                    <div key={env.key} className="p-3 flex items-start justify-between gap-4">
                      <div>
                        <code className="font-mono-tabular font-semibold text-slate-900 dark:text-white">{env.key}</code>
                        <p className="text-slate-500 mt-0.5">{env.description}</p>
                      </div>
                      <StatusText label={env.configured ? 'Configured' : 'Not Set'} tone={env.configured ? 'success' : 'warning'} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <p className="font-semibold text-slate-800 dark:text-slate-200">S2S Callback / Verification Webhook URL</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 p-2.5 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded font-mono-tabular break-all">
                  {`${window.location.origin}${activeGuide.callbackPath}`}
                </code>
                <button
                  type="button"
                  onClick={() => copyText(`${window.location.origin}${activeGuide.callbackPath}`, 'Callback URL')}
                  className="inline-flex items-center gap-1 px-3 py-2 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              {!activeGuideGateway.enabled && (
                <button
                  type="button"
                  onClick={async () => {
                    await toggleGateway(activeGuideGateway);
                  }}
                  className="px-4 py-2 font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-md"
                >
                  Enable in Sandbox Now
                </button>
              )}
              <button
                type="button"
                onClick={() => setGuideProvider(null)}
                className="px-4 py-2 font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md"
              >
                Close Guide
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={keyModal} title="Generate Scoped API Key" onClose={() => setKeyModal(false)}>
        {createdKeyOnce ? (
          <div className="space-y-3 text-xs">
            <p className="text-emerald-700 dark:text-emerald-400 font-medium">
              Copy this key now—for security it will not be shown again.
            </p>
            <code className="block p-3 bg-slate-100 dark:bg-slate-950 font-mono-tabular rounded break-all">{createdKeyOnce}</code>
            <button type="button" onClick={() => setKeyModal(false)} className="px-4 py-2 bg-blue-600 text-white rounded-md">
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={createKey} className="space-y-4">
            <div>
              <label htmlFor="key-name" className="block text-xs font-medium mb-1">Key Label</label>
              <input
                id="key-name"
                required
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="Next.js Custom Headless Storefront"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setKeyModal(false)} className="px-4 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg">
                Generate
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={whModal} title="Add Signed Webhook Endpoint" onClose={() => setWhModal(false)}>
        <form onSubmit={createWebhook} className="space-y-4">
          <div>
            <label htmlFor="wh-url" className="block text-xs font-medium mb-1">Public HTTPS Endpoint URL</label>
            <input
              id="wh-url"
              type="url"
              required
              value={whUrl}
              onChange={(e) => setWhUrl(e.target.value)}
              placeholder="https://erp.example.com/webhooks/storevize"
              className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setWhModal(false)} className="px-4 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg">
              Save Webhook
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={autoModal} title="Create Automation Workflow" onClose={() => setAutoModal(false)}>
        <form onSubmit={createRule} className="space-y-4">
          <div>
            <label htmlFor="auto-name" className="block text-xs font-medium mb-1">Rule Name</label>
            <input
              id="auto-name"
              required
              value={autoName}
              onChange={(e) => setAutoName(e.target.value)}
              placeholder="Alert VIP Concierge on High-Value Orders"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="auto-trig" className="block text-xs font-medium mb-1">Trigger</label>
              <select
                id="auto-trig"
                value={autoTrigger}
                onChange={(e) => setAutoTrigger(e.target.value as AutomationRule['trigger'])}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              >
                <option value="order.created">Order Created</option>
                <option value="inventory.low">Inventory Low</option>
                <option value="return.requested">Return Requested</option>
                <option value="abandoned_cart">Abandoned Cart</option>
              </select>
            </div>
            <div>
              <label htmlFor="auto-val" className="block text-xs font-medium mb-1">Threshold Value</label>
              <input
                id="auto-val"
                type="number"
                value={autoVal}
                onChange={(e) => setAutoVal(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label htmlFor="auto-act" className="block text-xs font-medium mb-1">Action</label>
            <select
              id="auto-act"
              value={autoAction}
              onChange={(e) => setAutoAction(e.target.value as AutomationRule['actionType'])}
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
            >
              <option value="notify_staff">Notify Staff</option>
              <option value="tag_customer">Tag Customer</option>
              <option value="send_email">Send Email</option>
              <option value="trigger_webhook">Trigger Webhook</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAutoModal(false)} className="px-4 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg">
              Save Rule
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function SettingsSection({ store, onStoreUpdated }: { store: Store; onStoreUpdated: (s: Store) => void }) {
  const { pushToast, setView, currencies, setCurrencies } = useAppStore();
  const [name, setName] = useState(store.name);
  const [tagline, setTagline] = useState(store.tagline);
  const [email, setEmail] = useState(store.email);
  const [phone, setPhone] = useState(store.phone || '');
  const [address, setAddress] = useState(store.address || '');
  const [timezone, setTimezone] = useState(store.timezone || 'Asia/Kolkata');
  const [defaultCurrency, setDefaultCurrency] = useState(store.defaultCurrency);
  const [supportedCurrencies, setSupportedCurrencies] = useState<string[]>(store.supportedCurrencies);
  const [customDomain, setCustomDomain] = useState(store.customDomain);
  const [seoTitle, setSeoTitle] = useState(store.seoTitle);
  const [gaId, setGaId] = useState(store.analyticsGaId || '');
  const [metaPixel, setMetaPixel] = useState(store.metaPixelId || '');
  const [taxInclusive, setTaxInclusive] = useState(store.taxInclusivePricing);
  const [guestCheckout, setGuestCheckout] = useState(store.guestCheckoutEnabled);

  const [rateDrafts, setRateDrafts] = useState<Record<string, string>>({});
  const [showAddCurrency, setShowAddCurrency] = useState(false);
  const [newCurrCode, setNewCurrCode] = useState('AED');
  const [newCurrSymbol, setNewCurrSymbol] = useState('د.إ');
  const [newCurrName, setNewCurrName] = useState('UAE Dirham');
  const [newCurrRate, setNewCurrRate] = useState('3.67');

  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'manager' | 'staff' | 'pos_cashier'>('manager');

  useEffect(() => {
    setName(store.name);
    setTagline(store.tagline);
    setEmail(store.email);
    setPhone(store.phone || '');
    setAddress(store.address || '');
    setTimezone(store.timezone || 'Asia/Kolkata');
    setDefaultCurrency(store.defaultCurrency);
    setSupportedCurrencies(store.supportedCurrencies);
    setCustomDomain(store.customDomain);
    setSeoTitle(store.seoTitle);
    setGaId(store.analyticsGaId || '');
    setMetaPixel(store.metaPixelId || '');
    setTaxInclusive(store.taxInclusivePricing);
    setGuestCheckout(store.guestCheckoutEnabled);
  }, [store]);

  const toggleSupportedCurrency = (code: string) => {
    setSupportedCurrencies((prev) => {
      if (prev.includes(code)) {
        if (code === defaultCurrency || prev.length <= 1) return prev;
        return prev.filter((c) => c !== code);
      }
      return [...prev, code];
    });
  };

  const saveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const normalizedSupported = supportedCurrencies.includes(defaultCurrency)
        ? supportedCurrencies
        : [...supportedCurrencies, defaultCurrency];
      const res = await apiRequest<{ store: Store }>(`/auth/stores/${store.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          tagline,
          email,
          phone,
          address,
          timezone,
          defaultCurrency,
          supportedCurrencies: normalizedSupported,
          customDomain,
          seoTitle,
          analyticsGaId: gaId,
          metaPixelId: metaPixel,
          taxInclusivePricing: taxInclusive,
          guestCheckoutEnabled: guestCheckout,
        }),
      });
      onStoreUpdated(res.store);
      pushToast('success', 'Store configuration and currency settings saved.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to save settings.');
    }
  };

  const updateRate = async (code: string) => {
    const val = Number(rateDrafts[code]);
    if (!Number.isFinite(val) || val <= 0) {
      pushToast('error', 'Enter a positive exchange rate.');
      return;
    }
    try {
      const res = await apiRequest<{ currency: CurrencyRate }>(`/stores/${store.id}/growth/currencies/${code}`, {
        method: 'PATCH',
        body: JSON.stringify({ rateFromBase: val }),
      });
      setCurrencies(currencies.map((c) => (c.code === code ? res.currency : c)));
      setRateDrafts((prev) => {
        const next = { ...prev };
        delete next[code];
        return next;
      });
      pushToast('success', `Updated ${code} exchange rate to ${val}.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to update rate.');
    }
  };

  const addCurrency = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ currency: CurrencyRate }>(`/stores/${store.id}/growth/currencies`, {
        method: 'POST',
        body: JSON.stringify({
          code: newCurrCode,
          symbol: newCurrSymbol,
          name: newCurrName,
          rateFromBase: Number(newCurrRate),
        }),
      });
      const exists = currencies.some((c) => c.code === res.currency.code);
      setCurrencies(
        exists
          ? currencies.map((c) => (c.code === res.currency.code ? res.currency : c))
          : [...currencies, res.currency],
      );
      if (!supportedCurrencies.includes(res.currency.code)) {
        setSupportedCurrencies((prev) => [...prev, res.currency.code]);
      }
      setShowAddCurrency(false);
      pushToast('success', `Added currency ${res.currency.code} (${res.currency.symbol}).`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to add currency.');
    }
  };

  const sendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/auth/stores/${store.id}/invite`, {
        method: 'POST',
        body: JSON.stringify({ name: inviteName, email: inviteEmail, role: inviteRole }),
      });
      pushToast('success', `Invited ${inviteName} (${inviteRole}) to ${store.name}.`);
      setInviteName('');
      setInviteEmail('');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Invitation failed.');
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Store Settings, INR / Multi-Currency & RBAC Team"
        description="Configure business details, default INR or global currency, custom domain, tracking pixels, exchange rates, and staff permissions."
        actions={
          <button
            type="button"
            onClick={() => setView({ name: 'onboarding' })}
            className="px-3.5 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-md whitespace-nowrap"
          >
            + Add Another Store
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={saveGeneral} className="lg:col-span-7 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
          <h2 className="font-display text-sm font-semibold">General, Currency & SEO Settings</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="st-name" className="block text-xs font-medium mb-1">Store Name</label>
              <input id="st-name" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
            </div>
            <div>
              <label htmlFor="st-email" className="block text-xs font-medium mb-1">Contact Email</label>
              <input id="st-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
            </div>
            <div>
              <label htmlFor="st-phone" className="block text-xs font-medium mb-1">Phone / WhatsApp Support</label>
              <input id="st-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
            </div>
            <div>
              <label htmlFor="st-tz" className="block text-xs font-medium mb-1">Timezone</label>
              <select id="st-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg">
                <option value="Asia/Kolkata">Asia/Kolkata (IST, UTC+5:30)</option>
                <option value="America/Los_Angeles">America/Los_Angeles (PST)</option>
                <option value="America/New_York">America/New_York (EST)</option>
                <option value="Europe/London">Europe/London (GMT)</option>
                <option value="Europe/Berlin">Europe/Berlin (CET)</option>
                <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
                <option value="Asia/Dubai">Asia/Dubai (GST)</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="st-addr" className="block text-xs font-medium mb-1">Business Address (Shown on Invoices & POS Receipts)</label>
              <input id="st-addr" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="st-tag" className="block text-xs font-medium mb-1">Store Tagline</label>
              <input id="st-tag" value={tagline} onChange={(e) => setTagline(e.target.value)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
            </div>

            <div>
              <label htmlFor="st-curr" className="block text-xs font-medium mb-1">Default Store Currency</label>
              <select
                id="st-curr"
                value={defaultCurrency}
                onChange={(e) => {
                  const next = e.target.value;
                  setDefaultCurrency(next);
                  if (!supportedCurrencies.includes(next)) {
                    setSupportedCurrencies((prev) => [...prev, next]);
                  }
                }}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol}) — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="st-dom" className="block text-xs font-medium">Custom Domain</label>
                <button
                  type="button"
                  onClick={() => useAppStore.getState().setView({ name: 'admin', section: 'domains' })}
                  className="text-[11px] font-semibold text-[#1875F0] hover:underline"
                >
                  Manage DNS &amp; SSL →
                </button>
              </div>
              <input id="st-dom" value={customDomain} onChange={(e) => setCustomDomain(e.target.value)} className="w-full px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
            </div>

            <div className="sm:col-span-2">
              <p className="text-xs font-medium mb-1.5">Enabled Storefront Currencies</p>
              <div className="flex flex-wrap gap-3 text-xs">
                {currencies.map((c) => (
                  <label key={c.code} className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={supportedCurrencies.includes(c.code)}
                      disabled={c.code === defaultCurrency}
                      onChange={() => toggleSupportedCurrency(c.code)}
                    />
                    <span className="font-mono-tabular">{c.code} ({c.symbol})</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="st-seo" className="block text-xs font-medium mb-1">SEO Meta Title</label>
              <input id="st-seo" value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="st-ga" className="block text-xs font-medium mb-1">GA4 ID</label>
                <input id="st-ga" value={gaId} onChange={(e) => setGaId(e.target.value)} placeholder="G-XXXXXXXX" className="w-full px-2.5 py-2 text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
              </div>
              <div>
                <label htmlFor="st-px" className="block text-xs font-medium mb-1">Meta Pixel</label>
                <input id="st-px" value={metaPixel} onChange={(e) => setMetaPixel(e.target.value)} placeholder="123456789" className="w-full px-2.5 py-2 text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-2 text-xs">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={taxInclusive} onChange={(e) => setTaxInclusive(e.target.checked)} />
              Tax-Inclusive Pricing (GST / VAT)
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={guestCheckout} onChange={(e) => setGuestCheckout(e.target.checked)} />
              Allow Guest Checkout
            </label>
          </div>

          <div className="pt-2">
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg">
              Save Store Settings
            </button>
          </div>
        </form>

        <div className="lg:col-span-5 space-y-5">
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold">Multi-Currency Exchange Rates</h2>
              <button
                type="button"
                onClick={() => setShowAddCurrency((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-md"
              >
                <Plus className="w-3 h-3" />
                Add Currency
              </button>
            </div>

            {showAddCurrency && (
              <form onSubmit={addCurrency} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg space-y-2 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  <input required maxLength={3} value={newCurrCode} onChange={(e) => setNewCurrCode(e.target.value.toUpperCase())} placeholder="ISO (AED)" className="px-2 py-1.5 font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded" />
                  <input required value={newCurrSymbol} onChange={(e) => setNewCurrSymbol(e.target.value)} placeholder="Symbol" className="px-2 py-1.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded" />
                  <input type="number" step="0.01" required value={newCurrRate} onChange={(e) => setNewCurrRate(e.target.value)} placeholder="Per 1 USD" className="px-2 py-1.5 font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded" />
                </div>
                <div className="flex gap-2">
                  <input required value={newCurrName} onChange={(e) => setNewCurrName(e.target.value)} placeholder="Currency Name" className="flex-1 px-2 py-1.5 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded" />
                  <button type="submit" className="px-3 py-1.5 bg-blue-600 text-white rounded font-medium">Add</button>
                </div>
              </form>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {currencies.map((c) => {
                const draftVal = rateDrafts[c.code] ?? String(c.rateFromBase);
                const dirty = rateDrafts[c.code] !== undefined && Number(rateDrafts[c.code]) !== c.rateFromBase;
                return (
                  <div key={c.code} className="py-2 flex items-center justify-between gap-2">
                    <span className="truncate">
                      <strong>{c.code}</strong> ({c.symbol}) — {c.name}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] text-slate-400">1 USD =</span>
                      <input
                        type="number"
                        step="0.01"
                        disabled={c.code === 'USD'}
                        aria-label={`Exchange rate for ${c.code}`}
                        value={draftVal}
                        onChange={(e) => setRateDrafts((prev) => ({ ...prev, [c.code]: e.target.value }))}
                        className="w-20 px-2 py-1 text-right font-mono-tabular bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded disabled:opacity-60"
                      />
                      {dirty && (
                        <button
                          type="button"
                          onClick={() => updateRate(c.code)}
                          className="px-2 py-1 bg-blue-600 text-white rounded font-medium"
                        >
                          Save
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <form onSubmit={sendInvite} className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
            <h2 className="font-display text-sm font-semibold">Invite Staff Member (RBAC)</h2>
            <input required value={inviteName} onChange={(e) => setInviteName(e.target.value)} placeholder="Staff Full Name" className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
            <input type="email" required value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="staff@company.com" className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg" />
            <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as typeof inviteRole)} className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg">
              <option value="admin">Admin (Full Store Control)</option>
              <option value="manager">Manager (Catalog, Orders, Inventory)</option>
              <option value="staff">Staff (Fulfillment & Support)</option>
              <option value="pos_cashier">POS Cashier (In-Store Register Only)</option>
            </select>
            <button type="submit" className="w-full py-2 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg">
              Send Role Invitation
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

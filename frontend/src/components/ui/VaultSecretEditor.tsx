import { CheckCircle2, KeyRound, Lock, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { useAppStore } from '../../store/useAppStore';

export interface VaultKeyField {
  key: string;
  label?: string;
  description?: string;
  secret?: boolean;
}

export function VaultSecretEditor({
  storeId,
  category,
  provider,
  title,
  fields,
  onSaved,
}: {
  storeId: string;
  category: 'payments' | 'connectors' | 'integrations';
  provider: string;
  title?: string;
  fields: VaultKeyField[];
  onSaved?: () => void;
}) {
  const { pushToast } = useAppStore();
  const [values, setValues] = useState<Record<string, string>>({});
  const [maskedPreviews, setMaskedPreviews] = useState<Record<string, string>>({});
  const [configuredKeys, setConfiguredKeys] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiRequest<{ configuredKeys: string[]; maskedPreviews: Record<string, string> }>(
      `/stores/${storeId}/vault/secrets/${category}/${provider}`,
    )
      .then((res) => {
        if (!cancelled) {
          setConfiguredKeys(res.configuredKeys || []);
          setMaskedPreviews(res.maskedPreviews || {});
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [storeId, category, provider]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, string> = {};
    for (const [k, v] of Object.entries(values)) {
      if (v.trim()) payload[k] = v.trim();
    }
    if (Object.keys(payload).length === 0) {
      pushToast('info', 'Enter at least one non-empty secret value to store in Vault.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest<{ configuredKeys: string[]; maskedPreviews: Record<string, string> }>(
        `/stores/${storeId}/vault/secrets/${category}/${provider}`,
        {
          method: 'PUT',
          body: JSON.stringify({ secrets: payload }),
        },
      );
      setConfiguredKeys(res.configuredKeys || []);
      setMaskedPreviews(res.maskedPreviews || {});
      setValues({});
      pushToast('success', `Saved ${Object.keys(payload).length} secret(s) to HashiCorp Vault for this store.`);
      onSaved?.();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to save secrets to Vault.');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setSaving(true);
    try {
      await apiRequest(`/stores/${storeId}/vault/secrets/${category}/${provider}`, {
        method: 'DELETE',
      });
      setConfiguredKeys([]);
      setMaskedPreviews({});
      setValues({});
      pushToast('info', 'Cleared Vault secrets for this provider.');
      onSaved?.();
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to clear Vault secrets.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="p-3.5 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 space-y-3 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
          <Lock className="w-3.5 h-3.5 text-[#1875F0]" />
          <span>{title || 'HashiCorp Vault Store Secrets (Multi-Tenant Isolated)'}</span>
        </div>
        {configuredKeys.length > 0 && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleClear()}
            className="inline-flex items-center gap-1 text-[11px] text-rose-600 hover:underline disabled:opacity-50"
          >
            <Trash2 className="w-3 h-3" /> Clear Vault Secrets
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {fields.map((f) => {
          const inVault = configuredKeys.includes(f.key);
          const preview = maskedPreviews[f.key];
          return (
            <div key={f.key}>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor={`vault-${provider}-${f.key}`} className="font-mono-tabular font-semibold text-[11px]">
                  {f.label || f.key}
                </label>
                {inVault && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono-tabular text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-3 h-3" /> {preview || 'In Vault'}
                  </span>
                )}
              </div>
              <input
                id={`vault-${provider}-${f.key}`}
                type={f.secret === false ? 'text' : 'password'}
                autoComplete="new-password"
                value={values[f.key] ?? ''}
                onChange={(e) => setValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
                placeholder={inVault ? `Stored (${preview || '••••••'}) — enter to rotate` : f.description || `Enter ${f.key}`}
                className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              />
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Stored strictly under this tenant &amp; store path in Vault. Never exposed to the storefront browser.
        </p>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#1875F0] hover:bg-[#1261C9] text-white disabled:opacity-50 shrink-0"
        >
          <KeyRound className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'Save to Vault'}
        </button>
      </div>
    </form>
  );
}

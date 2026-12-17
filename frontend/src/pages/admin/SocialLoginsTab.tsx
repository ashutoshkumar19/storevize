import { Check, Copy, ExternalLink, Eye, EyeOff, KeyRound, Save, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { useAppStore } from '../../store/useAppStore';
import type { SocialLoginProviderConfig, SocialLoginProviderId, Store } from '../../../../shared/types';

interface ProviderDoc {
  id: SocialLoginProviderId;
  label: string;
  envHint: string;
  docsUrl: string;
  portalLabel: string;
  scopes: string;
  setupNote: string;
  secretPlaceholder: string;
}

const SOCIAL_PROVIDER_DOCS: ProviderDoc[] = [
  {
    id: 'google',
    label: 'Google',
    envHint: 'GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET',
    docsUrl: 'https://console.cloud.google.com/apis/credentials',
    portalLabel: 'Google Cloud Console',
    scopes: 'openid email profile (OIDC + PKCE S256)',
    setupNote: 'Create an OAuth 2.0 Client ID (Web application) and add the Callback URL below under Authorized redirect URIs.',
    secretPlaceholder: 'Google Client Secret (optional if set in env)',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    envHint: 'FACEBOOK_APP_ID / FACEBOOK_APP_SECRET',
    docsUrl: 'https://developers.facebook.com/apps/',
    portalLabel: 'Meta for Developers',
    scopes: 'email, public_profile (Graph v22.0)',
    setupNote: 'Add the Facebook Login product to your Meta App and paste the Callback URL into Valid OAuth Redirect URIs.',
    secretPlaceholder: 'Facebook App Secret (optional if set in env)',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    envHint: 'INSTAGRAM_APP_ID / INSTAGRAM_APP_SECRET',
    docsUrl: 'https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login',
    portalLabel: 'Instagram API with Instagram Login',
    scopes: 'instagram_business_basic (Graph v21.0)',
    setupNote: 'Use Instagram API with Instagram Login (replaces deprecated Basic Display API). Add the Callback URL to OAuth Redirect URIs.',
    secretPlaceholder: 'Instagram App Secret (optional if set in env)',
  },
  {
    id: 'x',
    label: 'X (Twitter)',
    envHint: 'X_OAUTH_CLIENT_ID / X_OAUTH_CLIENT_SECRET',
    docsUrl: 'https://developer.x.com/en/portal/dashboard',
    portalLabel: 'X Developer Portal',
    scopes: 'users.read tweet.read (OAuth 2.0 PKCE S256)',
    setupNote: 'Enable OAuth 2.0 in User authentication settings. Works with Confidential Clients (with secret) or Public Clients (secret blank).',
    secretPlaceholder: 'X Client Secret (optional for Public PKCE clients)',
  },
  {
    id: 'apple',
    label: 'Apple',
    envHint: 'APPLE_CLIENT_ID / APPLE_CLIENT_SECRET',
    docsUrl: 'https://developer.apple.com/account/resources/identifiers/list/serviceId',
    portalLabel: 'Apple Developer Portal',
    scopes: 'name email (response_mode=form_post)',
    setupNote: 'Use your Services ID as Client ID and register the Callback URL under Return URLs. Secret accepts an ES256 JWT or JSON {"teamId","keyId","privateKey"}.',
    secretPlaceholder: 'ES256 JWT or {"teamId":"...","keyId":"...","privateKey":"..."}',
  },
];

function ProviderLogo({ id }: { id: SocialLoginProviderId }) {
  switch (id) {
    case 'google':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
          <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
          <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
          <path fill="#1877F2" d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.97h-1.513c-1.491 0-1.956.93-1.956 1.886v2.268h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073Z" />
          <path fill="#FFFFFF" d="M16.671 15.563l.532-3.49h-3.328V9.805c0-.955.465-1.886 1.956-1.886h1.513v-2.97s-1.374-.236-2.686-.236c-2.741 0-4.533 1.672-4.533 4.697v2.663H7.078v3.49h3.047V24a12.1 12.1 0 0 0 3.75 0v-8.437h2.796Z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
          <defs>
            <linearGradient id="sv-admin-ig-grad" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FD5949" />
              <stop offset="50%" stopColor="#D6249F" />
              <stop offset="100%" stopColor="#285AEB" />
            </linearGradient>
          </defs>
          <rect width="24" height="24" rx="6" fill="url(#sv-admin-ig-grad)" />
          <path fill="#FFFFFF" d="M12 6.865A5.135 5.135 0 1 0 17.135 12 5.133 5.133 0 0 0 12 6.865Zm0 8.468A3.333 3.333 0 1 1 15.333 12 3.339 3.339 0 0 1 12 15.333Zm6.538-8.671a1.2 1.2 0 1 1-1.2-1.2 1.197 1.197 0 0 1 1.2 1.2Z" />
        </svg>
      );
    case 'x':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0 text-zinc-900 dark:text-zinc-100" fill="currentColor" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case 'apple':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0 text-zinc-900 dark:text-zinc-100" fill="currentColor" aria-hidden="true">
          <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
        </svg>
      );
  }
}

export function SocialLoginsTab({
  store,
  onStoreUpdated,
}: {
  store: Store;
  onStoreUpdated?: (store: Store) => void;
}) {
  const { pushToast, stores, setStores } = useAppStore();
  const [socialLogins, setSocialLogins] = useState<Partial<Record<SocialLoginProviderId, SocialLoginProviderConfig>>>(
    store.socialLogins ?? {},
  );
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setSocialLogins(store.socialLogins ?? {});
  }, [store.socialLogins]);

  const origin =
    typeof window !== 'undefined'
      ? store.customDomain
        ? `https://${store.customDomain}`
        : window.location.origin
      : 'https://your-store.example.com';

  const copyCallback = (providerId: SocialLoginProviderId, url: string) => {
    void navigator.clipboard?.writeText(url);
    setCopiedId(providerId);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const sanitizedSocialLogins: Partial<Record<SocialLoginProviderId, SocialLoginProviderConfig>> = {};
      for (const p of SOCIAL_PROVIDER_DOCS) {
        const entry = socialLogins[p.id];
        if (!entry) continue;
        sanitizedSocialLogins[p.id] = {
          enabled: Boolean(entry.enabled),
          clientId: (entry.clientId ?? '').trim(),
          clientSecret: (entry.clientSecret ?? '').trim(),
        };
      }
      const res = await apiRequest<{ store: Store }>(`/auth/stores/${store.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ socialLogins: sanitizedSocialLogins }),
      });
      setStores(stores.map((s) => (s.id === res.store.id ? res.store : s)));
      onStoreUpdated?.(res.store);
      pushToast('success', 'Customer social login settings saved.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to save social login settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#DCE3EC] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-[#1C2532] dark:text-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#1875F0]" />
            Storefront Customer Social Logins
          </h3>
          <p className="text-xs text-[#5C6B7A] dark:text-slate-400">
            Configure OAuth 2.0 / OIDC providers for your storefront&apos;s customer sign-in and sign-up screen. Leave Client ID / Secret blank to fall back to platform environment variables.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#1875F0] hover:bg-[#1261C9] text-white transition-colors disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving…' : 'Save Social Logins'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {SOCIAL_PROVIDER_DOCS.map((p) => {
          const cfg = socialLogins[p.id] ?? { enabled: false, clientId: '', clientSecret: '' };
          const callbackUrl = `${origin}/api/v1/storefront/${encodeURIComponent(store.slug)}/auth/${p.id}/callback`;
          const isRevealed = Boolean(revealedSecrets[p.id]);

          return (
            <div
              key={p.id}
              className="rounded-xl border border-[#DCE3EC] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg border border-[#DCE3EC] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 flex items-center justify-center">
                    <ProviderLogo id={p.id} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#1C2532] dark:text-slate-100">{p.label}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          cfg.enabled
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {cfg.enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5C6B7A] dark:text-slate-400 font-mono-tabular mt-0.5">
                      Scopes: {p.scopes}
                    </p>
                  </div>
                </div>

                <label className="inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={Boolean(cfg.enabled)}
                    onChange={(e) =>
                      setSocialLogins({
                        ...socialLogins,
                        [p.id]: { ...cfg, enabled: e.target.checked },
                      })
                    }
                    className="sr-only peer"
                    aria-label={`Enable ${p.label} login`}
                  />
                  <div className="w-9 h-5 bg-zinc-200 dark:bg-zinc-700 rounded-full peer peer-checked:bg-[#1875F0] relative after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-4" />
                </label>
              </div>

              <p className="text-xs text-[#5C6B7A] dark:text-slate-400 leading-relaxed">{p.setupNote}</p>

              {/* Callback URL */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#1C2532] dark:text-slate-300">
                    Authorized Redirect / Callback URL
                  </span>
                  <a
                    href={p.docsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-[#1875F0] hover:underline"
                  >
                    {p.portalLabel} <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    readOnly
                    value={callbackUrl}
                    className="flex-1 px-2.5 py-1.5 rounded-md border border-[#DCE3EC] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 text-[11px] font-mono-tabular text-[#1C2532] dark:text-slate-300"
                  />
                  <button
                    type="button"
                    onClick={() => copyCallback(p.id, callbackUrl)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {copiedId === p.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === p.id ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              {/* Credentials */}
              <div className="grid grid-cols-1 gap-2.5 pt-1">
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-[#1C2532] dark:text-slate-300">
                    Client ID / App ID
                  </label>
                  <input
                    type="text"
                    value={cfg.clientId || ''}
                    onChange={(e) =>
                      setSocialLogins({
                        ...socialLogins,
                        [p.id]: { ...cfg, clientId: e.target.value },
                      })
                    }
                    placeholder={`Client ID (or ${p.envHint})`}
                    className="w-full px-3 py-2 rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-[#1C2532] dark:text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-[#1C2532] dark:text-slate-300 flex items-center gap-1">
                    <KeyRound className="w-3 h-3" /> Client Secret
                  </label>
                  <div className="relative">
                    <input
                      type={isRevealed ? 'text' : 'password'}
                      value={cfg.clientSecret || ''}
                      onChange={(e) =>
                        setSocialLogins({
                          ...socialLogins,
                          [p.id]: { ...cfg, clientSecret: e.target.value },
                        })
                      }
                      placeholder={p.secretPlaceholder}
                      className="w-full pl-3 pr-9 py-2 rounded-md border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-[#1C2532] dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setRevealedSecrets((prev) => ({ ...prev, [p.id]: !prev[p.id] }))}
                      aria-label={isRevealed ? 'Hide secret' : 'Show secret'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

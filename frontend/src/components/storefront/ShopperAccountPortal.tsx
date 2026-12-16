import { LogOut, MapPin, Package, RefreshCw, RotateCcw, Sparkles, UserCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { formatMoney } from '../../../../shared/commerce-engine';
import type { Customer, Order, ReturnRma, Store, SubscriptionPlanRecord } from '../../../../shared/types';

export function ShopperAccountPortal({
  store,
  activeCurrency,
  onReorder,
}: {
  store: Store;
  activeCurrency: string;
  onReorder: (order: Order) => void;
}) {
  const tokenKey = `storevize_shopper_token_${store.slug}`;
  const [token, setToken] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(tokenKey);
    } catch {
      return null;
    }
  });
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('authError') || '';
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthToken = params.get('shopperToken');
    const authErr = params.get('authError');
    if (oauthToken) {
      try {
        window.localStorage.setItem(tokenKey, oauthToken);
      } catch {
        // ignore
      }
      setToken(oauthToken);
    }
    if (oauthToken || authErr) {
      params.delete('shopperToken');
      params.delete('authError');
      const clean = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState(null, '', clean);
    }
  }, [tokenKey]);

  const [profile, setProfile] = useState<{
    customer: Customer;
    orders: Order[];
    returns: ReturnRma[];
    subscriptions: SubscriptionPlanRecord[];
  } | null>(null);
  const [tab, setTab] = useState<'orders' | 'addresses' | 'returns' | 'subscriptions'>('orders');
  const [newAddress, setNewAddress] = useState({
    label: 'Home',
    line1: '',
    city: '',
    region: '',
    postalCode: '',
    country: store.country || 'IN',
  });
  const [returnReason, setReturnReason] = useState('');
  const [returnOrderId, setReturnOrderId] = useState('');

  const loadProfile = useCallback(
    async (tok: string) => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch(`/api/v1/storefront/${encodeURIComponent(store.slug)}/account/me`, {
          headers: { Authorization: `Bearer ${tok}` },
        });
        if (!res.ok) {
          throw new Error('Session expired');
        }
        const data = await res.json();
        setProfile(data);
      } catch {
        setToken(null);
        setProfile(null);
        try {
          window.localStorage.removeItem(tokenKey);
        } catch {
          // ignore
        }
      } finally {
        setLoading(false);
      }
    },
    [store.slug, tokenKey],
  );

  useEffect(() => {
    if (token) {
      void loadProfile(token);
    }
  }, [token, loadProfile]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const endpoint = mode === 'login' ? 'login' : 'register';
      const res = await fetch(`/api/v1/storefront/${encodeURIComponent(store.slug)}/account/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'login' ? { email, password } : { name, email, password, phone }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Authentication failed.');
      try {
        window.localStorage.setItem(tokenKey, data.token);
      } catch {
        // ignore
      }
      setToken(data.token);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setToken(null);
    setProfile(null);
    try {
      window.localStorage.removeItem(tokenKey);
    } catch {
      // ignore
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !profile) return;
    const next = [...(profile.customer.addresses || []), newAddress];
    const res = await fetch(`/api/v1/storefront/${encodeURIComponent(store.slug)}/account/addresses`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ addresses: next }),
    });
    if (res.ok) {
      const data = await res.json();
      setProfile({ ...profile, customer: data.customer });
      setNewAddress({ label: 'Home', line1: '', city: '', region: '', postalCode: '', country: store.country || 'IN' });
    }
  };

  const handleRequestReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !profile || !returnOrderId) return;
    const res = await fetch(`/api/v1/storefront/${encodeURIComponent(store.slug)}/account/returns`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ orderId: returnOrderId, reason: returnReason }),
    });
    if (res.ok) {
      const data = await res.json();
      setProfile({ ...profile, returns: [data.returnRequest, ...profile.returns] });
      setReturnReason('');
      setReturnOrderId('');
    }
  };

  if (!token || !profile) {
    return (
      <div className="rounded-2xl border border-black/10 bg-white/80 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold flex items-center gap-2">
            <UserCheck className="w-5 h-5" />
            Shopper Account Portal
          </h3>
          <div className="flex gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`px-3 py-1 rounded-full border ${mode === 'login' ? 'bg-zinc-900 text-white border-zinc-900' : 'border-zinc-300'}`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`px-3 py-1 rounded-full border ${mode === 'register' ? 'bg-zinc-900 text-white border-zinc-900' : 'border-zinc-300'}`}
            >
              Create Account
            </button>
          </div>
        </div>
        <p className="text-xs opacity-75">
          Sign in to manage saved shipping addresses, track orders, one-click reorder, request returns, and view loyalty points.
        </p>
        {error && <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">{error}</div>}
        <form onSubmit={handleAuth} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {mode === 'register' && (
            <>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name"
                className="px-3 py-2 rounded-lg border border-zinc-300 text-sm bg-white"
              />
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone (optional)"
                className="px-3 py-2 rounded-lg border border-zinc-300 text-sm bg-white"
              />
            </>
          )}
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            className="px-3 py-2 rounded-lg border border-zinc-300 text-sm bg-white"
          />
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min 6 chars)"
            className="px-3 py-2 rounded-lg border border-zinc-300 text-sm bg-white"
          />
          <button
            type="submit"
            disabled={loading}
            className="sm:col-span-2 py-2.5 rounded-lg bg-zinc-900 text-white text-sm font-medium hover:bg-zinc-800 disabled:opacity-60"
          >
            {loading ? 'Please wait…' : mode === 'login' ? 'Sign In to Account' : 'Create Shopper Account'}
          </button>
        </form>
        {(() => {
          const enabledSocials = (['google', 'facebook', 'instagram', 'x', 'apple'] as const).filter(
            (p) => store.socialLogins?.[p]?.enabled,
          );
          if (enabledSocials.length === 0) return null;
          const labels: Record<(typeof enabledSocials)[number], string> = {
            google: 'Google',
            facebook: 'Facebook',
            instagram: 'Instagram',
            x: 'X',
            apple: 'Apple',
          };
          return (
            <div className="pt-3 border-t border-zinc-200 space-y-2.5">
              <div className="text-xs text-center opacity-70">Or continue with</div>
              <div className="flex flex-wrap gap-2">
                {enabledSocials.map((pid) => (
                  <a
                    key={pid}
                    href={`/api/v1/storefront/${encodeURIComponent(store.slug)}/auth/${pid}/start`}
                    className="flex-1 min-w-[110px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-300 bg-white text-xs font-medium text-zinc-900 hover:bg-zinc-50 transition"
                  >
                    {labels[pid]}
                  </a>
                ))}
              </div>
            </div>
          );
        })()}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-black/10 bg-white/85 p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/10 pb-4">
        <div>
          <h3 className="text-lg font-semibold">{profile.customer.name}</h3>
          <p className="text-xs opacity-70">{profile.customer.email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-medium text-amber-800 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            {profile.customer.loyaltyPoints} Loyalty Pts
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
            Credit: {formatMoney(profile.customer.storeCredit, store.defaultCurrency)}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-300 text-xs hover:bg-zinc-100"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['orders', `Orders (${profile.orders.length})`, Package],
            ['addresses', `Addresses (${profile.customer.addresses.length})`, MapPin],
            ['returns', `Returns (${profile.returns.length})`, RotateCcw],
            ['subscriptions', `Subscriptions (${profile.subscriptions.length})`, RefreshCw],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
              tab === id ? 'bg-zinc-900 text-white border-zinc-900' : 'border-zinc-200 hover:bg-zinc-100'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'orders' && (
        <div className="space-y-3">
          {profile.orders.length === 0 ? (
            <p className="text-sm opacity-70">No orders placed with this account yet.</p>
          ) : (
            profile.orders.map((o) => (
              <div key={o.id} className="rounded-xl border border-zinc-200 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-sm">Order #{o.orderNumber}</div>
                  <div className="text-xs opacity-70">
                    {new Date(o.createdAt).toLocaleDateString()} · {o.status} · {o.items.length} item(s)
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-sm">{formatMoney(o.total, o.currency || activeCurrency)}</span>
                  <button
                    type="button"
                    onClick={() => onReorder(o)}
                    className="px-3 py-1.5 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800"
                  >
                    One-Click Reorder
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'addresses' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {profile.customer.addresses.map((a, idx) => (
              <div key={idx} className="rounded-xl border border-zinc-200 p-3 text-xs space-y-1">
                <div className="font-semibold">{a.label}</div>
                <div>{a.line1}</div>
                <div>
                  {a.city}, {a.region} {a.postalCode} · {a.country}
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={handleAddAddress} className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-zinc-200">
            <input
              type="text"
              required
              placeholder="Label (e.g. Home, Office)"
              value={newAddress.label}
              onChange={(e) => setNewAddress({ ...newAddress, label: e.target.value })}
              className="px-3 py-2 rounded-lg border border-zinc-300 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Street address"
              value={newAddress.line1}
              onChange={(e) => setNewAddress({ ...newAddress, line1: e.target.value })}
              className="sm:col-span-2 px-3 py-2 rounded-lg border border-zinc-300 text-xs"
            />
            <input
              type="text"
              required
              placeholder="City"
              value={newAddress.city}
              onChange={(e) => setNewAddress({ ...newAddress, city: e.target.value })}
              className="px-3 py-2 rounded-lg border border-zinc-300 text-xs"
            />
            <input
              type="text"
              required
              placeholder="State / Region"
              value={newAddress.region}
              onChange={(e) => setNewAddress({ ...newAddress, region: e.target.value })}
              className="px-3 py-2 rounded-lg border border-zinc-300 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Postal Code"
              value={newAddress.postalCode}
              onChange={(e) => setNewAddress({ ...newAddress, postalCode: e.target.value })}
              className="px-3 py-2 rounded-lg border border-zinc-300 text-xs"
            />
            <button type="submit" className="sm:col-span-3 py-2 rounded-lg bg-zinc-900 text-white text-xs font-medium">
              Save New Address
            </button>
          </form>
        </div>
      )}

      {tab === 'returns' && (
        <div className="space-y-4">
          {profile.orders.length > 0 && (
            <form onSubmit={handleRequestReturn} className="flex flex-wrap gap-2">
              <select
                required
                value={returnOrderId}
                onChange={(e) => setReturnOrderId(e.target.value)}
                className="px-3 py-2 rounded-lg border border-zinc-300 text-xs bg-white"
              >
                <option value="">Select order to return…</option>
                {profile.orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    #{o.orderNumber} ({formatMoney(o.total, o.currency)})
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="Reason for return…"
                className="flex-1 min-w-48 px-3 py-2 rounded-lg border border-zinc-300 text-xs"
              />
              <button type="submit" className="px-4 py-2 rounded-lg bg-zinc-900 text-white text-xs font-medium">
                Submit Return Request
              </button>
            </form>
          )}
          <div className="space-y-2">
            {profile.returns.map((r) => (
              <div key={r.id} className="rounded-xl border border-zinc-200 p-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold">RMA #{r.orderNumber}</span> — {r.reason}
                </div>
                <span className="px-2 py-0.5 rounded-full bg-zinc-100 font-medium capitalize">{r.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'subscriptions' && (
        <div className="space-y-2">
          {profile.subscriptions.length === 0 ? (
            <p className="text-sm opacity-70">No active subscriptions.</p>
          ) : (
            profile.subscriptions.map((s) => (
              <div key={s.id} className="rounded-xl border border-zinc-200 p-3 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold">{s.productTitle}</div>
                  <div className="opacity-70">Every {s.interval} · Next: {s.nextBillingDate}</div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-medium">{s.status}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

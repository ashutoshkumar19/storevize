import { ArrowLeft, KeyRound, Lock } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { StoreVizeLogo } from '../components/ui/Primitives';
import { apiRequest } from '../lib/api';
import type { Store } from '../../../shared/types';
import { useAppStore, type SessionUser } from '../store/useAppStore';

export function AuthPage({
  initialMode = 'login',
  resetToken,
}: {
  initialMode?: 'login' | 'register' | 'reset-confirm';
  resetToken?: string;
}) {
  const { user, setView, setSession, pushToast } = useAppStore();

  useEffect(() => {
    if (user && initialMode !== 'reset-confirm') {
      setView({ name: 'admin', section: 'overview' });
    }
  }, [user, initialMode, setView]);
  const [mode, setMode] = useState<'login' | 'register' | 'reset' | 'reset-confirm'>(initialMode);
  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [resetMessage, setResetMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResetMessage('');
    setSubmitting(true);
    try {
      if (mode === 'reset-confirm') {
        await apiRequest<{ ok: boolean }>('/auth/password-reset/confirm', {
          method: 'POST',
          body: JSON.stringify({ token: resetToken, newPassword: password }),
        });
        pushToast('success', 'Password updated. Please sign in with your new password.');
        setPassword('');
        setMode('login');
        return;
      }
      if (mode === 'reset') {
        const res = await apiRequest<{ message: string }>('/auth/password-reset', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setResetMessage(res.message);
        return;
      }
      if (mode === 'register') {
        const res = await apiRequest<{ token: string; user: SessionUser; stores: Store[] }>('/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, password, businessName }),
        });
        setSession(res.token, res.user, res.stores);
        pushToast('success', `Welcome to StoreVize, ${res.user.name}.`);
        setView({ name: 'onboarding' });
      } else {
        const res = await apiRequest<{ token: string; user: SessionUser; stores: Store[] }>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setSession(res.token, res.user, res.stores);
        pushToast('success', `Signed in as ${res.user.name}`);
        setView({ name: 'admin', section: 'overview' });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#EAF1FF] via-[#F8FAFC] to-[#FFF7E8] dark:from-[#050914] dark:via-[#0B1222] dark:to-[#131C31] flex flex-col justify-center py-12 px-4 sm:px-6">
      {/* Architectural ambient mesh & subtle grid */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-32 h-[28rem] w-[28rem] rounded-full bg-[#1875F0]/18 dark:bg-[#1875F0]/20 blur-3xl" />
        <div className="absolute top-1/3 -right-32 h-[26rem] w-[26rem] rounded-full bg-[#F59E0B]/14 dark:bg-[#F59E0B]/12 blur-3xl" />
        <div className="absolute -bottom-36 left-1/3 h-[24rem] w-[24rem] rounded-full bg-[#10B981]/12 dark:bg-[#10B981]/10 blur-3xl" />
        <div
          className="absolute inset-0 opacity-[0.35] dark:opacity-[0.16]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(100, 116, 139, 0.28) 1px, transparent 0)',
            backgroundSize: '28px 28px',
          }}
        />
      </div>

      <div className="relative z-10 max-w-md w-full mx-auto">
        <div className="flex items-center justify-between mb-6">
          <button
            type="button"
            onClick={() => setView({ name: 'landing' })}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-slate-300 hover:text-[#1875F0] dark:hover:text-blue-400 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to StoreVize
          </button>
          <StoreVizeLogo />
        </div>

        <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border border-white/80 dark:border-slate-800/90 rounded-2xl p-7 sm:p-8 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.14)] dark:shadow-[0_24px_64px_-16px_rgba(0,0,0,0.6)]">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#1C2532] dark:text-white">
            {mode === 'login' ? 'Sign in to StoreVize' : mode === 'register' ? 'Create your StoreVize store' : 'Reset Password'}
          </h1>
          <p className="text-sm text-[#5C6B7A] dark:text-slate-400 mt-1">
            {mode === 'login'
              ? 'Access your StoreVize Control Panel and stores.'
              : mode === 'register'
                ? 'Launch an isolated merchant tenant and Instant Site.'
                : 'Enter your merchant email to queue a recovery link.'}
          </p>

          <div className="mt-5 flex p-1 bg-[#EEF2F7] dark:bg-slate-800 rounded-md text-xs font-semibold">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={`flex-1 py-1.5 rounded transition-colors ${mode === 'login' ? 'bg-white dark:bg-slate-900 text-[#1C2532] dark:text-white shadow-sm' : 'text-[#5C6B7A] dark:text-slate-400'}`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(''); }}
              className={`flex-1 py-1.5 rounded transition-colors ${mode === 'register' ? 'bg-white dark:bg-slate-900 text-[#1C2532] dark:text-white shadow-sm' : 'text-[#5C6B7A] dark:text-slate-400'}`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="mt-4 p-3 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
          {resetMessage && (
            <div className="mt-4 p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300">
              {resetMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-semibold text-[#3B4859] dark:text-slate-300 mb-1">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1875F0]"
                  />
                </div>
                <div>
                  <label htmlFor="auth-biz" className="block text-xs font-semibold text-[#3B4859] dark:text-slate-300 mb-1">
                    Business / Store Name
                  </label>
                  <input
                    id="auth-biz"
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Northwind Goods"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1875F0]"
                  />
                </div>
              </>
            )}

            {mode !== 'reset-confirm' && (
              <div>
                <label htmlFor="auth-email" className="block text-xs font-semibold text-[#3B4859] dark:text-slate-300 mb-1">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="merchant@company.com"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1875F0]"
                />
              </div>
            )}

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="auth-pass" className="block text-xs font-semibold text-[#3B4859] dark:text-slate-300">
                    {mode === 'reset-confirm' ? 'New Password' : 'Password'}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => setMode('reset')}
                      className="text-xs font-medium text-[#1875F0] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  id="auth-pass"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-[#CBD5E1] dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1875F0]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#1875F0] hover:bg-[#1261C9] rounded-md transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {mode === 'reset' ? <KeyRound className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              {submitting ? 'Please wait…' : mode === 'login' ? 'Sign In to Control Panel' : mode === 'register' ? 'Create Store & Continue' : 'Send Reset Link'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

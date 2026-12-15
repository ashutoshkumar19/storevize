/**
 * @license
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import React, { Component, Suspense, lazy, useEffect, useState } from 'react';
import { ToastHost } from './components/ui/Primitives';
import { apiRequest, getAuthToken } from './lib/api';
import type { CurrencyRate, Store } from '../../shared/types';
import { type SessionUser, useAppStore } from './store/useAppStore';

// Route-level code splitting to dramatically reduce initial JS payload & improve LCP/INP
const LandingPage = lazy(() => import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })));
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const OnboardingWizard = lazy(() => import('./pages/OnboardingWizard').then((m) => ({ default: m.OnboardingWizard })));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout').then((m) => ({ default: m.AdminLayout })));
const StorefrontEngine = lazy(() =>
  import('./pages/storefront/StorefrontEngine').then((m) => ({ default: m.StorefrontEngine })),
);
const PlatformAdminPage = lazy(() =>
  import('./pages/PlatformAdminPage').then((m) => ({ default: m.PlatformAdminPage })),
);
const DocsPage = lazy(() => import('./pages/DocsPage').then((m) => ({ default: m.DocsPage })));

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Unexpected UI error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main id="main-content" className="min-h-screen flex flex-col items-center justify-center bg-[#F4F6F9] p-6 text-center">
          <div className="max-w-md w-full bg-white border border-[#DCE3EC] rounded-lg p-6 shadow-sm space-y-3">
            <h1 className="font-display text-lg font-bold text-[#1C2532]">Something went wrong</h1>
            <p className="text-sm text-[#5C6B7A]">
              An unexpected error interrupted this screen. Your store data remains safely stored.
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#1875F0] hover:bg-[#1261C9] rounded-md transition-colors"
            >
              Reload StoreVize
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

function PageLoadingFallback({ label = 'Loading StoreVize…' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen flex items-center justify-center bg-[#F4F6F9] dark:bg-slate-950 text-[#5C6B7A] dark:text-slate-300 text-sm"
    >
      {label}
    </div>
  );
}

export default function App() {
  const { view, setView, setSession, clearSession, pushToast } = useAppStore();
  const [bootstrapping, setBootstrapping] = useState(false);

  // Hydrate persisted session on browser refresh & support deep links (?docs=, ?autostart=1, ?store=, custom domains)
  useEffect(() => {
    const existingToken = getAuthToken();
    const params = new URLSearchParams(window.location.search);
    if (existingToken && params.get('autostart') !== '1') {
      setBootstrapping(true);
      apiRequest<{ user: SessionUser; stores: Store[]; currencies?: CurrencyRate[] }>('/auth/me')
        .then((res) => {
          setSession(existingToken, res.user, res.stores, res.currencies);
        })
        .catch(() => {
          clearSession();
        })
        .finally(() => setBootstrapping(false));
    }

    const resetToken = params.get('resetToken');
    if (resetToken) {
      setView({ name: 'auth', mode: 'reset-confirm', resetToken });
      return;
    }
    const docsParam = params.get('docs');
    if (docsParam !== null) {
      setView({ name: 'docs', chapterId: docsParam === '1' || docsParam === '' ? undefined : docsParam });
      return;
    }
    const storeSlug = params.get('store');
    if (storeSlug) {
      setView({ name: 'storefront', slug: storeSlug });
      return;
    }
    if (params.get('autostart') === '1') {
      setBootstrapping(true);
      apiRequest<{ token: string; user: SessionUser; stores: Store[]; currencies?: CurrencyRate[] }>('/auth/demo', {
        method: 'POST',
        body: JSON.stringify({ tenant: 'alder' }),
      })
        .then((res) => {
          setSession(res.token, res.user, res.stores, res.currencies);
          setView({ name: 'admin', section: 'overview' });
        })
        .catch((err) => {
          pushToast('error', err instanceof Error ? err.message : 'Auto-start failed.');
        })
        .finally(() => setBootstrapping(false));
      return;
    }

    // Dedicated storefront port (e.g. :3100) opens the storefront directly instead of SaaS admin landing
    const sfPort = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_STOREFRONT_PORT || '3100';
    if (window.location.port === sfPort) {
      setBootstrapping(true);
      apiRequest<{ stores: Array<{ slug: string }> }>('/storefront')
        .then((res) => {
          if (res.stores?.[0]?.slug) {
            setView({ name: 'storefront', slug: res.stores[0].slug });
          }
        })
        .catch(() => undefined)
        .finally(() => setBootstrapping(false));
      return;
    }

    // Custom domain auto-resolution when accessed via a merchant's connected hostname
    const host = window.location.hostname.toLowerCase();
    if (host && host !== 'localhost' && host !== '127.0.0.1' && !host.endsWith('.local')) {
      setBootstrapping(true);
      apiRequest<{ resolved: boolean; storeSlug?: string; redirectTo?: string | null }>(
        `/storefront/resolve-host?host=${encodeURIComponent(host)}`,
      )
        .then((res) => {
          if (res.resolved && res.storeSlug) {
            setView({ name: 'storefront', slug: res.storeSlug });
          }
        })
        .catch(() => undefined)
        .finally(() => setBootstrapping(false));
    }
  }, [setSession, clearSession, setView, pushToast]);

  return (
    <AppErrorBoundary>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-md focus:bg-[#1875F0] focus:text-white focus:text-sm focus:font-semibold focus:shadow-lg"
      >
        Skip to main content
      </a>
      {bootstrapping ? (
        <PageLoadingFallback label="Preparing StoreVize Control Panel…" />
      ) : (
        <Suspense fallback={<PageLoadingFallback />}>
          {view.name === 'landing' ? (
            <LandingPage />
          ) : view.name === 'auth' ? (
            <AuthPage initialMode={view.mode} resetToken={view.resetToken} />
          ) : view.name === 'onboarding' ? (
            <OnboardingWizard />
          ) : view.name === 'admin' ? (
            <AdminLayout section={view.section} />
          ) : view.name === 'storefront' ? (
            <StorefrontEngine slug={view.slug} previewFromAdmin={view.previewFromAdmin} />
          ) : view.name === 'docs' ? (
            <DocsPage initialChapterId={view.chapterId} returnToAdminSection={view.returnToAdminSection} />
          ) : (
            <PlatformAdminPage />
          )}
        </Suspense>
      )}
      <ToastHost />
    </AppErrorBoundary>
  );
}

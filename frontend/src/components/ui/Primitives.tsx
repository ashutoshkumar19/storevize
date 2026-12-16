import { AlertCircle, CheckCircle2, Info, Package, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import storevizeLogoUrl from '../../assets/storevize-logo.png';
import { useAppStore } from '../../store/useAppStore';

export function StoreVizeLogo({
  inverted = false,
  compact = false,
  className = '',
}: {
  inverted?: boolean;
  compact?: boolean;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2 select-none whitespace-nowrap shrink-0 ${className}`}>
      <img
        src={storevizeLogoUrl}
        alt="StoreVize logo"
        width={28}
        height={28}
        className="w-7 h-7 object-contain shrink-0 rounded-md"
      />
      {!compact && (
        <span
          className={`font-display font-extrabold text-[18px] tracking-tight ${
            inverted ? 'text-white' : 'text-[#1C2532] dark:text-white'
          }`}
        >
          StoreVize
        </span>
      )}
    </span>
  );
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackTitle,
  loading = 'lazy',
  fetchPriority,
}: {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EEF2F7] dark:bg-slate-800/80 text-slate-400 dark:text-slate-500 select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <Package className="w-7 h-7 mb-1.5 opacity-60" aria-hidden="true" />
        <span className="text-xs font-medium px-3 text-center line-clamp-2">{fallbackTitle || alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      fetchPriority={fetchPriority}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function ToastHost() {
  const { toasts, dismissToast } = useAppStore();
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 left-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      role="region"
      aria-label="Notifications"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.kind === 'error' ? 'alert' : 'status'}
          className="pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-md bg-[#1F2A37]/80 dark:bg-slate-100/85 backdrop-blur-md text-white dark:text-slate-900 shadow-lg border border-slate-700/70 dark:border-slate-200/80 text-sm"
        >
          {t.kind === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />}
          {t.kind === 'error' && <AlertCircle className="w-4 h-4 text-rose-400 dark:text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />}
          {t.kind === 'info' && <Info className="w-4 h-4 text-[#4DA3FF] dark:text-[#1875F0] shrink-0 mt-0.5" aria-hidden="true" />}
          <span className="flex-1 leading-snug">{t.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            aria-label="Dismiss notification"
            className="opacity-70 hover:opacity-100 transition-opacity"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function SectionHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-[#DCE3EC] dark:border-slate-800">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#1C2532] dark:text-slate-100">{title}</h1>
        {description && <p className="text-sm text-[#5C6B7A] dark:text-slate-400 mt-1">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2.5 flex-wrap shrink-0">{actions}</div>}
    </div>
  );
}

export function StatTile({
  label,
  value,
  sublabel,
}: {
  label: string;
  value: string;
  sublabel?: string;
}) {
  return (
    <div className="p-5 bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md">
      <p className="text-xs font-semibold text-[#5C6B7A] dark:text-slate-400">{label}</p>
      <p className="font-mono-tabular text-2xl font-bold text-[#1C2532] dark:text-slate-100 mt-2 tracking-tight">
        {value}
      </p>
      {sublabel && <p className="text-xs text-[#6B7A8C] dark:text-slate-400 mt-1">{sublabel}</p>}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-xl',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  const titleId = React.useId();
  const dialogRef = React.useRef<HTMLDivElement>(null);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prevFocus?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1C2532]/55 backdrop-blur-[2px]">
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`w-full ${maxWidth} max-h-[88vh] flex flex-col bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-lg shadow-2xl overflow-hidden focus:outline-none`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#DCE3EC] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900">
          <h2 id={titleId} className="font-display text-base font-bold text-[#1C2532] dark:text-slate-100">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="py-12 px-6 text-center bg-white dark:bg-slate-900 border border-[#DCE3EC] dark:border-slate-800 rounded-md">
      <p className="font-display text-base font-semibold text-[#1C2532] dark:text-slate-100">{title}</p>
      <p className="text-sm text-[#5C6B7A] dark:text-slate-400 mt-1.5 max-w-md mx-auto">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 px-4 py-2 text-sm font-semibold text-white bg-[#1875F0] hover:bg-[#1261C9] rounded-md transition-colors whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function StatusText({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info' }) {
  const toneClasses = {
    neutral: 'text-[#5C6B7A] dark:text-slate-400',
    success: 'text-[#008A4B] dark:text-emerald-400',
    warning: 'text-[#B45309] dark:text-amber-400',
    danger: 'text-[#D92D20] dark:text-rose-400',
    info: 'text-[#1875F0] dark:text-blue-400',
  };
  return <span className={`text-xs font-semibold capitalize ${toneClasses[tone]}`}>{label.replace(/_/g, ' ')}</span>;
}

import React, { useEffect, useState } from 'react';
import { CheckCircle2, SkipForward } from 'lucide-react';
import type { StoreProfile } from '@aurelia/shared';

export type AppIdentity = 'pos' | 'customer' | 'driver';

export function BrandMark({
  variant = 'pos',
  size = 40,
  className = '',
}: {
  variant?: AppIdentity;
  size?: number;
  className?: string;
}) {
  const src =
    variant === 'customer'
      ? '/icons/customer-icon.svg'
      : variant === 'driver'
        ? '/icons/driver-icon.svg'
        : '/icons/pos-icon.svg';

  return (
    <img
      src={src}
      width={size}
      height={size}
      alt={`Aurelia ${variant} icon`}
      className={`rounded-xl shadow-sm shrink-0 select-none ${className}`}
    />
  );
}

interface SplashScreenProps {
  variant: AppIdentity;
  store?: StoreProfile | null;
  durationMs?: number;
  onFinish: () => void;
}

const SPLASH_THEMES: Record<
  AppIdentity,
  {
    title: string;
    subtitle: string;
    bgClass: string;
    accentBar: string;
    badge: string;
  }
> = {
  pos: {
    title: 'AureliaPOS & ERP',
    subtitle: 'Universal Multi-Retail Point of Sale, Inventory & Procurement OS',
    bgClass: 'from-emerald-950 via-emerald-900 to-slate-950',
    accentBar: 'from-emerald-400 to-amber-400',
    badge: 'POS TERMINAL v1.0',
  },
  customer: {
    title: 'Aurelia Shop',
    subtitle: 'Instant Storefront, Loyalty Wallet & Live GPS Order Tracking',
    bgClass: 'from-emerald-900 via-teal-900 to-slate-950',
    accentBar: 'from-emerald-400 to-orange-400',
    badge: 'CUSTOMER APP',
  },
  driver: {
    title: 'Aurelia Dispatch',
    subtitle: 'High-Accuracy GPS Courier Telemetry & Proof-of-Delivery',
    bgClass: 'from-slate-950 via-blue-950 to-slate-900',
    accentBar: 'from-orange-500 to-sky-400',
    badge: 'COURIER GPS APP',
  },
};

export const SplashScreen: React.FC<SplashScreenProps> = ({
  variant,
  store,
  durationMs = 1500,
  onFinish,
}) => {
  const [progress, setProgress] = useState(14);
  const theme = SPLASH_THEMES[variant];

  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - start;
      const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
      setProgress(pct);
      if (pct >= 100) {
        window.clearInterval(timer);
        window.setTimeout(onFinish, 180);
      }
    }, 40);
    return () => window.clearInterval(timer);
  }, [durationMs, onFinish]);

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-br ${theme.bgClass} text-white px-6`}
      role="status"
      aria-label={`Loading ${theme.title}`}
    >
      <div className="relative flex flex-col items-center max-w-sm text-center">
        {/* Pulse rings */}
        <div className="relative mb-7 flex items-center justify-center">
          <span className="absolute h-32 w-32 rounded-3xl border border-white/15 animate-ping [animation-duration:2.2s]" />
          <span className="absolute h-28 w-28 rounded-3xl border border-white/25" />
          <BrandMark variant={variant} size={92} className="relative z-10 shadow-2xl ring-2 ring-white/25" />
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-mono font-semibold tracking-widest text-emerald-200 ring-1 ring-white/15 mb-3">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          {theme.badge}
        </span>

        <h1 className="font-heading text-3xl font-bold tracking-tight text-white">
          {variant === 'customer' && store ? store.name : theme.title}
        </h1>
        <p className="mt-2 text-sm text-slate-300 leading-relaxed">
          {variant === 'customer' && store ? store.tagline : theme.subtitle}
        </p>

        {/* Progress meter */}
        <div className="mt-8 w-64">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className={`h-full rounded-full bg-gradient-to-r ${theme.accentBar} transition-all duration-100`}
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-2.5 flex items-center justify-between text-xs font-mono text-slate-300">
            <span>{progress < 100 ? 'Syncing live store telemetry...' : 'Ready'}</span>
            <span>{progress}%</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onFinish}
          className="mt-8 inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white/90 hover:bg-white/20 transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-white/60"
        >
          <SkipForward className="w-3.5 h-3.5" />
          Skip Splash
        </button>
      </div>
    </div>
  );
};

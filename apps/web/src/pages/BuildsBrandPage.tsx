import './surfaces.css';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, ExternalLink, Layers, MonitorPlay, PackageCheck, ShieldCheck, Smartphone } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { AppIdentity, BrandMark, SplashScreen } from '../components/brand/AureliaBrand';

export const BuildsBrandPage: React.FC = () => {
  const { activeStore } = useStore();
  const [previewSplash, setPreviewSplash] = useState<AppIdentity | null>(null);

  const apps: Array<{
    id: AppIdentity;
    title: string;
    role: string;
    iconPng: string;
    iconSvg: string;
    manifest: string;
    route: string;
  }> = [
    {
      id: 'pos',
      title: 'POS terminal',
      role: 'Counter billing, thermal receipts and inventory.',
      iconPng: '/icons/pos-512.png',
      iconSvg: '/icons/pos-icon.svg',
      manifest: '/manifest-pos.webmanifest',
      route: '/pos',
    },
    {
      id: 'pos',
      title: 'Mobile POS',
      role: 'Scan barcodes and take orders on the shop floor.',
      iconPng: '/icons/pos-512.png',
      iconSvg: '/icons/pos-icon.svg',
      manifest: '/manifest-pos.webmanifest',
      route: '/mobile-pos',
    },
    {
      id: 'customer',
      title: 'Aurelia Shop',
      role: 'Browse products, view receipts and track orders.',
      iconPng: '/icons/customer-512.png',
      iconSvg: '/icons/customer-icon.svg',
      manifest: '/manifest-customer.webmanifest',
      route: '/customer-app',
    },
    {
      id: 'driver',
      title: 'Aurelia Dispatch',
      role: 'Follow routes and confirm deliveries with a code.',
      iconPng: '/icons/driver-512.png',
      iconSvg: '/icons/driver-icon.svg',
      manifest: '/manifest-driver.webmanifest',
      route: '/delivery-app',
    },
  ];

  return (
    <div className="brand-library min-h-screen bg-slate-50 py-8 px-4 sm:px-6">
      {previewSplash && (
        <SplashScreen
          variant={previewSplash}
          store={activeStore}
          durationMs={1800}
          onFinish={() => setPreviewSplash(null)}
        />
      )}

      <div className="max-w-6xl mx-auto space-y-8">
        <div>
          <div className="text-xs font-mono uppercase tracking-widest text-emerald-700 font-bold">
            AureliaPOS · App library
          </div>
          <h1 className="font-heading text-3xl font-extrabold text-slate-900 mt-1">
            Brand assets & builds
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Open an app, preview its launch screen or download its icons.
          </p>
        </div>

        {/* App Icons & Splash Previews */}
        <div className="grid md:grid-cols-2 gap-5">
          {apps.map((app) => (
            <div
              key={app.route}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-4">
                  <BrandMark variant={app.id} size={72} />
                  <div>
                    <h2 className="font-heading font-bold text-base text-slate-900">{app.title}</h2>
                    <p className="text-xs text-slate-600 mt-0.5">{app.role}</p>
                  </div>
                </div>

                <div className="asset-files">
                  <a href={app.manifest} download>{app.route === '/mobile-pos' ? 'Shared POS manifest' : 'App manifest'}</a>
                  <a href={app.iconPng.replace('512', '192')} download>PNG 192 × 192</a>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewSplash(app.id)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3 py-2 text-xs font-bold cursor-pointer"
                >
                  <MonitorPlay className="w-3.5 h-3.5 text-emerald-400" />
                  Preview
                </button>
                <a
                  href={app.iconPng}
                  download
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  PNG 512
                </a>
                <Link
                  to={app.route}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-2 text-xs font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Launch
                </Link>
                <a
                  href={app.iconSvg}
                  download
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  SVG
                </a>
              </div>
            </div>
          ))}
        </div>

        {/* Production Builds & Package Architecture */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2 font-heading font-bold text-lg text-slate-900">
            <PackageCheck className="w-5 h-5 text-emerald-700" />
            <span>Production build</span>
            <code className="text-xs font-mono bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
              npm run build
            </code>
          </div>

          <div className="grid md:grid-cols-3 gap-4 text-xs">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1.5">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-emerald-700" />
                1. Web & PWA Production Bundle
              </div>
              <p className="text-slate-600">
                Vite production build (<code className="font-mono">apps/web/dist</code>) with Customer Storefront, POS Terminal, ERP Admin, Synced Customer View, and app manifests.
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1.5">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                2. Unified Node + SQLite Server
              </div>
              <p className="text-slate-600">
                Compiled TypeScript backend (<code className="font-mono">apps/server/dist</code>) serving REST API, WebSocket hub, Multer image uploads, and standalone production web bundle.
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1.5">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-orange-600" />
                3. Installable Mobile Apps + Portable Bundle
              </div>
              <p className="text-slate-600">
                Dedicated PWA manifests & icons for Customer App & Delivery Driver GPS App, plus packaged portable <code className="font-mono">builds/</code> distribution bundle.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

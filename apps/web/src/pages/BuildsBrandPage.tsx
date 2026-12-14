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
      title: 'AureliaPOS & ERP Terminal',
      role: 'Cashier POS, Thermal 80mm/58mm Billing, Procurement & Inventory OS',
      iconPng: '/icons/pos-512.png',
      iconSvg: '/icons/pos-icon.svg',
      manifest: '/manifest-pos.webmanifest',
      route: '/pos',
    },
    {
      id: 'pos',
      title: 'Aurelia Handheld (Mobile Barcode POS App)',
      role: 'Mobile Ordering, Camera/USB Barcode Scanning, Walk-In Records & Thermal Print',
      iconPng: '/icons/pos-512.png',
      iconSvg: '/icons/pos-icon.svg',
      manifest: '/manifest-pos.webmanifest',
      route: '/mobile-pos',
    },
    {
      id: 'customer',
      title: 'Aurelia Shop (Customer App)',
      role: 'Mobile Retail Shopping, Loyalty Wallet, Digital Bills & GPS Order Tracking',
      iconPng: '/icons/customer-512.png',
      iconSvg: '/icons/customer-icon.svg',
      manifest: '/manifest-customer.webmanifest',
      route: '/customer-app',
    },
    {
      id: 'driver',
      title: 'Aurelia Dispatch (Driver GPS App)',
      role: 'Courier High-Accuracy GPS Telemetry, Route Guidance & OTP POD',
      iconPng: '/icons/driver-512.png',
      iconSvg: '/icons/driver-icon.svg',
      manifest: '/manifest-driver.webmanifest',
      route: '/delivery-app',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6">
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
            Brand System, App Icons, Splash Screens & Production Builds
          </div>
          <h1 className="font-heading text-3xl font-extrabold text-slate-900 mt-1">
            AureliaPOS Brand Assets & Multi-Platform Build Center
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Inspect vector logos, multi-resolution PNG app icons, live interactive splash screens, PWA install manifests, and production build targets.
          </p>
        </div>

        {/* App Icons & Splash Previews */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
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

                <div className="bg-slate-50 rounded-xl p-3 text-[11px] font-mono text-slate-600 space-y-1">
                  <div>Vector: {app.iconSvg}</div>
                  <div>App Icon: {app.iconPng} (512×512 & 192×192)</div>
                  <div>Manifest: {app.manifest}</div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewSplash(app.id)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3 py-2 text-xs font-bold cursor-pointer"
                >
                  <MonitorPlay className="w-3.5 h-3.5 text-emerald-400" />
                  Preview Splash
                </button>
                <a
                  href={app.iconPng}
                  download
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  PNG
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
            <span>Deliverable Build Pipeline</span>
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
                Vite production build (<code className="font-mono">apps/web/dist</code>) with Customer Storefront, POS Terminal, ERP Admin, Synced Customer View, and PWA Service Worker.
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

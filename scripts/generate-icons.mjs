import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const iconsDir = path.join(rootDir, 'apps', 'web', 'public', 'icons');
fs.mkdirSync(iconsDir, { recursive: true });

// Precision Geometric SVG App Icons (512x512 master artboards)
const POS_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="posBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#064E3B"/>
      <stop offset="55%" stop-color="#047857"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </linearGradient>
    <linearGradient id="posAccent" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#34D399"/>
      <stop offset="100%" stop-color="#10B981"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#posBg)"/>
  <rect x="34" y="34" width="444" height="444" rx="88" fill="none" stroke="#34D399" stroke-opacity="0.24" stroke-width="4"/>
  <!-- Receipt / Precision Octagon Prism -->
  <path d="M138 104 H374 A24 24 0 0 1 398 128 V388 L366 364 L334 388 L302 364 L270 388 L238 364 L206 388 L174 364 L138 388 A24 24 0 0 1 114 364 V128 A24 24 0 0 1 138 104 Z" fill="#FFFFFF" fill-opacity="0.96"/>
  <!-- Aurelia A-Prism Cutout & Scanner Laser -->
  <path d="M256 146 L332 288 H292 L256 218 L220 288 H180 Z" fill="#064E3B"/>
  <rect x="218" y="256" width="76" height="22" rx="11" fill="url(#posAccent)"/>
  <line x1="154" y1="322" x2="358" y2="322" stroke="#EA580C" stroke-width="10" stroke-linecap="round"/>
  <circle cx="358" cy="144" r="14" fill="#EA580C"/>
</svg>`;

const CUSTOMER_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="custBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#059669"/>
      <stop offset="100%" stop-color="#064E3B"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#custBg)"/>
  <circle cx="388" cy="126" r="88" fill="#EA580C" fill-opacity="0.22"/>
  <path d="M142 186 H370 L392 384 C394 402 380 418 362 418 H150 C132 418 118 402 120 384 Z" fill="#FFFFFF"/>
  <path d="M196 186 V158 C196 118 223 92 256 92 C289 92 316 118 316 158 V186" fill="none" stroke="#FFFFFF" stroke-width="26" stroke-linecap="round"/>
  <path d="M256 234 L310 338 H280 L256 290 L232 338 H202 Z" fill="#064E3B"/>
  <circle cx="256" cy="364" r="14" fill="#EA580C"/>
</svg>`;

const DRIVER_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="drvBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="100%" stop-color="#1E3A8A"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#drvBg)"/>
  <circle cx="256" cy="256" r="168" fill="none" stroke="#38BDF8" stroke-opacity="0.25" stroke-width="8"/>
  <circle cx="256" cy="256" r="116" fill="none" stroke="#EA580C" stroke-opacity="0.45" stroke-width="8" stroke-dasharray="18 14"/>
  <!-- GPS Navigation Arrow + Location Pulse -->
  <path d="M256 106 L372 368 L256 312 L140 368 Z" fill="#EA580C" stroke="#FFFFFF" stroke-width="14" stroke-linejoin="round"/>
  <circle cx="256" cy="242" r="24" fill="#FFFFFF"/>
</svg>`;

function writeIconSet(prefix, svgStr) {
  fs.writeFileSync(path.join(iconsDir, `${prefix}-icon.svg`), svgStr, 'utf-8');
  for (const size of [192, 512]) {
    const resvg = new Resvg(svgStr, {
      fitTo: { mode: 'width', value: size },
    });
    const png = resvg.render().asPng();
    fs.writeFileSync(path.join(iconsDir, `${prefix}-${size}.png`), png);
  }
}

writeIconSet('pos', POS_ICON_SVG);
writeIconSet('customer', CUSTOMER_ICON_SVG);
writeIconSet('driver', DRIVER_ICON_SVG);

// Favicon
fs.writeFileSync(path.join(iconsDir, 'favicon.svg'), POS_ICON_SVG, 'utf-8');
const favPng = new Resvg(POS_ICON_SVG, { fitTo: { mode: 'width', value: 64 } }).render().asPng();
fs.writeFileSync(path.join(iconsDir, 'favicon.png'), favPng);

// PWA Manifests
const publicDir = path.join(rootDir, 'apps', 'web', 'public');
fs.writeFileSync(
  path.join(publicDir, 'manifest-pos.webmanifest'),
  JSON.stringify(
    {
      name: 'AureliaPOS — Retail & ERP OS',
      short_name: 'AureliaPOS',
      start_url: '/pos',
      display: 'standalone',
      background_color: '#064E3B',
      theme_color: '#047857',
      icons: [
        { src: '/icons/pos-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icons/pos-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
      ],
    },
    null,
    2
  )
);

fs.writeFileSync(
  path.join(publicDir, 'manifest-customer.webmanifest'),
  JSON.stringify(
    {
      name: 'Aurelia Shop — Customer App',
      short_name: 'Aurelia Shop',
      start_url: '/customer-app',
      display: 'standalone',
      background_color: '#059669',
      theme_color: '#059669',
      icons: [
        { src: '/icons/customer-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icons/customer-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
      ],
    },
    null,
    2
  )
);

fs.writeFileSync(
  path.join(publicDir, 'manifest-driver.webmanifest'),
  JSON.stringify(
    {
      name: 'Aurelia Dispatch — Driver GPS App',
      short_name: 'Aurelia Dispatch',
      start_url: '/delivery-app',
      display: 'standalone',
      background_color: '#0F172A',
      theme_color: '#EA580C',
      icons: [
        { src: '/icons/driver-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icons/driver-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
      ],
    },
    null,
    2
  )
);

console.log('Generated SVG & PNG app icons + PWA manifests in', iconsDir);

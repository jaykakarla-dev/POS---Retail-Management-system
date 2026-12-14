// Studio-grade realistic SVG product artwork generator tailored by product name & 4 angles (front, back, left, right).

import type { ProductShape3D } from '@aurelia/shared';

export type ProductSide = 'front' | 'back' | 'left' | 'right';

export function inferProductShape3d(name: string, vertical: string): ProductShape3D {
  const n = name.toLowerCase();
  if (vertical === 'plywood' && (n.includes('ply') || n.includes('board') || n.includes('laminate') || n.includes('veneer'))) {
    return 'sheet';
  }
  if (n.includes('tv') || n.includes('monitor') || n.includes('thermometer')) return 'screen';
  if (n.includes('milk') || n.includes('oil') || n.includes('juice') || n.includes('liquid') || n.includes('disinfectant') || n.includes('honey') || n.includes('bottle') || n.includes('water') || n.includes('wash') || n.includes('omega')) {
    return 'bottle';
  }
  if (n.includes('strip') || n.includes('tablet') || n.includes('capsule')) return 'blister';
  if (vertical === 'furniture') return 'furniture';
  return 'box';
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function extractWeightOrSize(name: string): string {
  const m = name.match(/(\d+(?:\.\d+)?\s*(?:kg|g|ml|L|mm|ft|cm|W|Pack\/\d+|Strip\/\d+|Box\/\d+|\d+"))/i);
  return m ? m[1] : '';
}

function renderFrontIllustration(name: string, vertical: string, sku: string): string {
  const n = name.toLowerCase();
  const unitTag = escapeXml(extractWeightOrSize(name));

  // --- SUPERMARKET & GROCERY ---
  if (n.includes('rice') || n.includes('atta') || n.includes('dal')) {
    const isAtta = n.includes('atta');
    const bagColor = isAtta ? '#F5E6C8' : '#FEF3C7';
    const band = isAtta ? '#B45309' : '#065F46';
    return `
      <ellipse cx="200" cy="242" rx="90" ry="16" fill="#0F172A" fill-opacity="0.16"/>
      <path d="M124 68 Q200 54 276 68 L286 226 Q288 240 270 242 L130 242 Q112 240 114 226 Z" fill="${bagColor}" stroke="#78350F" stroke-width="2.5"/>
      <path d="M132 58 L268 58 L274 74 L126 74 Z" fill="#D97706" stroke="#78350F" stroke-width="2"/>
      <rect x="130" y="96" width="140" height="72" rx="12" fill="${band}"/>
      <text x="200" y="124" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" font-weight="800" fill="#FFFFFF">${isAtta ? 'SHARBATI ATTA' : n.includes('dal') ? 'ORGANIC DAL' : 'ROYAL BASMATI'}</text>
      <text x="200" y="144" text-anchor="middle" font-family="system-ui,sans-serif" font-size="10" font-weight="600" fill="#FDE68A">PREMIUM RESERVE GRAIN</text>
      <circle cx="200" cy="198" r="24" fill="#FFFFFF" stroke="${band}" stroke-width="2"/>
      <text x="200" y="203" text-anchor="middle" font-family="ui-monospace,monospace" font-size="12" font-weight="800" fill="${band}">${unitTag || 'GRAIN'}</text>
      <path d="M148 228 Q162 218 176 228 M188 228 Q202 218 216 228 M228 228 Q242 218 256 228" stroke="#D97706" stroke-width="2" fill="none"/>`;
  }

  if (n.includes('milk') || n.includes('juice')) {
    const isJuice = n.includes('juice');
    const c1 = isJuice ? '#FB923C' : '#0284C7';
    const c2 = isJuice ? '#FFF7ED' : '#EFF6FF';
    return `
      <ellipse cx="200" cy="246" rx="70" ry="12" fill="#0F172A" fill-opacity="0.16"/>
      <!-- 3D Gable-top Carton -->
      <polygon points="145,76 225,76 248,96 122,96" fill="${c1}" stroke="#0F172A" stroke-width="2"/>
      <rect x="158" y="48" width="54" height="28" rx="4" fill="#E2E8F0" stroke="#0F172A" stroke-width="2"/>
      <rect x="122" y="96" width="126" height="146" rx="6" fill="${c2}" stroke="#0F172A" stroke-width="2.2"/>
      <rect x="122" y="132" width="126" height="62" fill="${c1}"/>
      <circle cx="218" cy="70" r="10" fill="#FFFFFF" stroke="#0F172A" stroke-width="2"/>
      <text x="185" y="158" text-anchor="middle" font-family="system-ui,sans-serif" font-size="15" font-weight="800" fill="#FFFFFF">${isJuice ? 'VALENCIA' : 'A2 PURE MILK'}</text>
      <text x="185" y="176" text-anchor="middle" font-family="system-ui,sans-serif" font-size="10" font-weight="700" fill="#FEF3C7">${isJuice ? '100% COLD PRESSED' : 'FARM CHILLED DAILY'}</text>
      <text x="185" y="222" text-anchor="middle" font-family="ui-monospace,monospace" font-size="12" font-weight="800" fill="${c1}">${unitTag || '1 L'}</text>`;
  }

  if (n.includes('mango') || n.includes('avocado') || n.includes('tomato')) {
    const isMango = n.includes('mango');
    const isAvo = n.includes('avocado');
    const f1 = isMango ? '#F59E0B' : isAvo ? '#3F6212' : '#DC2626';
    const f2 = isMango ? '#FDE047' : isAvo ? '#84CC16' : '#F87171';
    return `
      <ellipse cx="200" cy="240" rx="108" ry="14" fill="#0F172A" fill-opacity="0.16"/>
      <!-- Harvest Eco Crate -->
      <rect x="96" y="152" width="208" height="82" rx="8" fill="#B45309" stroke="#78350F" stroke-width="2.5"/>
      <line x1="96" y1="180" x2="304" y2="180" stroke="#78350F" stroke-width="2.5"/>
      <line x1="96" y1="208" x2="304" y2="208" stroke="#78350F" stroke-width="2.5"/>
      <!-- Fresh Fruits inside crate -->
      <ellipse cx="148" cy="136" rx="34" ry="40" transform="rotate(-14 148 136)" fill="${f1}" stroke="#1E293B" stroke-width="2"/>
      <ellipse cx="140" cy="124" rx="12" ry="16" fill="${f2}" fill-opacity="0.55"/>
      <ellipse cx="204" cy="130" rx="36" ry="42" fill="${f1}" stroke="#1E293B" stroke-width="2"/>
      <ellipse cx="195" cy="118" rx="13" ry="16" fill="${f2}" fill-opacity="0.6"/>
      <ellipse cx="256" cy="138" rx="32" ry="38" transform="rotate(14 256 138)" fill="${f1}" stroke="#1E293B" stroke-width="2"/>
      <path d="M196 86 Q216 66 232 82 Q212 94 196 86 Z" fill="#16A34A" stroke="#14532D" stroke-width="1.5"/>
      <rect x="148" y="176" width="104" height="32" rx="6" fill="#FEF3C7"/>
      <text x="200" y="196" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" font-weight="800" fill="#78350F">${isMango ? 'ALPHONSO' : isAvo ? 'HASS AVOCADO' : 'VINE TOMATO'}</text>`;
  }

  if (n.includes('olive oil') || n.includes('honey') || n.includes('laundry') || n.includes('disinfectant') || n.includes('face wash') || n.includes('water')) {
    const isOil = n.includes('olive oil');
    const isHoney = n.includes('honey');
    const isWater = n.includes('water');
    const liquid = isOil ? '#65A30D' : isHoney ? '#D97706' : isWater ? '#38BDF8' : '#0EA5E9';
    const bottleBg = isOil ? '#14532D' : isHoney ? '#FEF3C7' : isWater ? '#E0F2FE' : '#FFFFFF';
    return `
      <ellipse cx="200" cy="246" rx="66" ry="11" fill="#0F172A" fill-opacity="0.16"/>
      <rect x="180" y="38" width="40" height="22" rx="5" fill="#1E293B"/>
      <path d="M182 60 L218 60 L236 106 L236 232 Q236 244 222 244 L178 244 Q164 244 164 232 L164 106 Z" fill="${bottleBg}" stroke="#0F172A" stroke-width="2.5"/>
      <rect x="170" y="118" width="60" height="88" rx="6" fill="${liquid}" fill-opacity="0.88" stroke="#0F172A" stroke-width="1.5"/>
      <rect x="174" y="140" width="52" height="44" rx="4" fill="#FFFFFF" fill-opacity="0.94"/>
      <text x="200" y="160" text-anchor="middle" font-family="system-ui,sans-serif" font-size="10" font-weight="800" fill="#0F172A">${isOil ? 'OLIVE OIL' : isHoney ? 'RAW HONEY' : isWater ? 'SPARKLING' : 'PURE CARE'}</text>
      <text x="200" y="175" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9.5" font-weight="700" fill="#047857">${unitTag || '1 L'}</text>
      <line x1="176" y1="86" x2="176" y2="226" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="5" stroke-linecap="round"/>`;
  }

  if (n.includes('sourdough') || n.includes('chocolate') || n.includes('butter') || n.includes('pasta')) {
    const isChoc = n.includes('chocolate');
    const isBread = n.includes('sourdough');
    if (isBread) {
      return `
        <ellipse cx="200" cy="222" rx="112" ry="16" fill="#0F172A" fill-opacity="0.16"/>
        <path d="M98 186 Q98 106 200 106 Q302 106 302 186 Q302 216 266 216 L134 216 Q98 216 98 186 Z" fill="#D97706" stroke="#78350F" stroke-width="3"/>
        <path d="M138 124 Q164 146 154 176 M192 118 Q216 146 206 180 M242 126 Q262 150 250 178" stroke="#FEF3C7" stroke-width="5" stroke-linecap="round" fill="none"/>`;
    }
    return `
      <ellipse cx="200" cy="236" rx="95" ry="14" fill="#0F172A" fill-opacity="0.16"/>
      <rect x="116" y="70" width="168" height="158" rx="14" fill="${isChoc ? '#451A03' : '#FEF3C7'}" stroke="#1E293B" stroke-width="2.5"/>
      <rect x="134" y="96" width="132" height="84" rx="8" fill="${isChoc ? '#78350F' : '#F59E0B'}"/>
      <text x="200" y="136" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" font-weight="800" fill="#FFFFFF">${isChoc ? '70% DARK COCOA' : n.includes('butter') ? 'GRASS-FED BUTTER' : 'ITALIAN PENNE'}</text>
      <text x="200" y="158" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" font-weight="700" fill="#FDE68A">${unitTag || 'ARTISAN'}</text>`;
  }

  if (n.includes('coffee') || n.includes('tea') || n.includes('almond') || n.includes('saffron') || n.includes('salt') || n.includes('eggs') || n.includes('yogurt') || n.includes('towel')) {
    const isEggs = n.includes('eggs');
    if (isEggs) {
      return `
        <rect x="92" y="96" width="216" height="120" rx="14" fill="#D6D3D1" stroke="#57534E" stroke-width="2.5"/>
        ${[0, 1, 2, 3].map((c) => [0, 1].map((r) => `<ellipse cx="${126 + c * 48}" cy="${134 + r * 44}" rx="18" ry="22" fill="#B45309" stroke="#78350F" stroke-width="1.5"/>`).join('')).join('')}`;
    }
    const bg = n.includes('coffee') ? '#451A03' : n.includes('tea') ? '#065F46' : n.includes('saffron') ? '#991B1B' : n.includes('salt') ? '#FDA4AF' : '#1E3A8A';
    return `
      <ellipse cx="200" cy="240" rx="80" ry="13" fill="#0F172A" fill-opacity="0.16"/>
      <rect x="128" y="64" width="144" height="170" rx="16" fill="${bg}" stroke="#0F172A" stroke-width="2.5"/>
      <rect x="142" y="102" width="116" height="86" rx="10" fill="#FFFFFF" fill-opacity="0.95"/>
      <text x="200" y="136" text-anchor="middle" font-family="system-ui,sans-serif" font-size="13" font-weight="800" fill="${bg}">${escapeXml(name.split(' ')[0].toUpperCase())}</text>
      <text x="200" y="156" text-anchor="middle" font-family="system-ui,sans-serif" font-size="10" font-weight="700" fill="#475569">${escapeXml(name.split(' ').slice(1, 3).join(' ').toUpperCase())}</text>
      <text x="200" y="176" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" font-weight="800" fill="#047857">${unitTag || escapeXml(sku)}</text>`;
  }

  // --- PLYWOOD, TIMBER & HARDWARE ---
  if (vertical === 'plywood') {
    if (n.includes('hinge') || n.includes('adhesive') || n.includes('tape') || n.includes('cutting')) {
      return `
        <ellipse cx="200" cy="236" rx="92" ry="13" fill="#0F172A" fill-opacity="0.16"/>
        <rect x="116" y="72" width="168" height="156" rx="14" fill="#92400E" stroke="#451A03" stroke-width="2.5"/>
        <rect x="134" y="100" width="132" height="92" rx="10" fill="#FFFBEB"/>
        <path d="M158 134 L204 134 L204 162 L158 162 Z M204 148 L242 148" stroke="#451A03" stroke-width="6" fill="none" stroke-linecap="round"/>
        <circle cx="232" cy="148" r="10" fill="#D97706"/>
        <text x="200" y="210" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" font-weight="800" fill="#FEF3C7">ARCHITECTURAL HARDWARE</text>`;
    }
    return `
      <ellipse cx="200" cy="244" rx="116" ry="12" fill="#0F172A" fill-opacity="0.15"/>
      <!-- Stacked Plywood Sheets with Realistic Wood Grain -->
      <rect x="92" y="54" width="216" height="182" rx="6" fill="#D97706" stroke="#78350F" stroke-width="2.5"/>
      <rect x="98" y="60" width="204" height="170" rx="4" fill="#FDE68A" fill-opacity="0.55"/>
      <path d="M98 92 Q165 82 225 96 T302 90 M98 132 Q170 144 235 128 T302 134 M98 176 Q160 165 230 180 T302 174 M98 208 Q175 218 245 204 T302 210" stroke="#92400E" stroke-opacity="0.45" stroke-width="2.5" fill="none"/>
      <rect x="134" y="114" width="132" height="58" rx="6" fill="#78350F" fill-opacity="0.9"/>
      <text x="200" y="138" text-anchor="middle" font-family="system-ui,sans-serif" font-size="13" font-weight="800" fill="#FFFFFF">${n.includes('marine') ? 'IS:710 MARINE PLY' : n.includes('hdhmr') ? 'HDHMR BOARD' : 'TIMBERCRAFT 8×4FT'}</text>
      <text x="200" y="158" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" font-weight="700" fill="#FDE68A">${unitTag || '18mm · 32 sq.ft'}</text>`;
  }

  // --- FURNITURE & HOME DECOR ---
  if (vertical === 'furniture') {
    if (n.includes('sofa')) {
      return `
        <ellipse cx="200" cy="222" rx="135" ry="14" fill="#0F172A" fill-opacity="0.15"/>
        <rect x="74" y="118" width="252" height="62" rx="14" fill="#CBD5E1" stroke="#334155" stroke-width="2.5"/>
        <rect x="64" y="144" width="272" height="48" rx="12" fill="#E2E8F0" stroke="#334155" stroke-width="2.5"/>
        <rect x="86" y="132" width="70" height="36" rx="8" fill="#F8FAFC" stroke="#64748B" stroke-width="1.5"/>
        <rect x="165" y="132" width="70" height="36" rx="8" fill="#F8FAFC" stroke="#64748B" stroke-width="1.5"/>
        <rect x="244" y="132" width="70" height="36" rx="8" fill="#F8FAFC" stroke="#64748B" stroke-width="1.5"/>
        <line x1="84" y1="192" x2="78" y2="218" stroke="#78350F" stroke-width="6" stroke-linecap="round"/>
        <line x1="316" y1="192" x2="322" y2="218" stroke="#78350F" stroke-width="6" stroke-linecap="round"/>`;
    }
    if (n.includes('chandelier')) {
      return `
        <line x1="200" y1="24" x2="200" y2="86" stroke="#1E293B" stroke-width="3"/>
        <line x1="130" y1="86" x2="270" y2="86" stroke="#B45309" stroke-width="5" stroke-linecap="round"/>
        <rect x="84" y="122" width="232" height="18" rx="9" fill="#D97706" stroke="#78350F" stroke-width="2"/>
        <ellipse cx="200" cy="146" rx="120" ry="18" fill="#FEF08A" fill-opacity="0.55"/>`;
    }
    if (n.includes('chair')) {
      return `
        <ellipse cx="200" cy="236" rx="70" ry="10" fill="#0F172A" fill-opacity="0.15"/>
        <rect x="150" y="64" width="100" height="92" rx="18" fill="#1E293B" stroke="#0F172A" stroke-width="2.5"/>
        <rect x="142" y="158" width="116" height="22" rx="8" fill="#334155"/>
        <line x1="200" y1="180" x2="200" y2="220" stroke="#475569" stroke-width="8"/>
        <line x1="156" y1="226" x2="244" y2="226" stroke="#1E293B" stroke-width="7" stroke-linecap="round"/>`;
    }
    return `
      <ellipse cx="200" cy="226" rx="134" ry="14" fill="#0F172A" fill-opacity="0.15"/>
      <!-- Solid Oak Table / Bed / Console -->
      <rect x="76" y="114" width="248" height="24" rx="5" fill="#B45309" stroke="#78350F" stroke-width="2.5"/>
      <rect x="92" y="138" width="216" height="16" fill="#92400E"/>
      <line x1="104" y1="154" x2="96" y2="220" stroke="#78350F" stroke-width="10" stroke-linecap="round"/>
      <line x1="296" y1="154" x2="304" y2="220" stroke="#78350F" stroke-width="10" stroke-linecap="round"/>
      <line x1="146" y1="154" x2="146" y2="210" stroke="#92400E" stroke-width="7" stroke-linecap="round"/>
      <line x1="254" y1="154" x2="254" y2="210" stroke="#92400E" stroke-width="7" stroke-linecap="round"/>`;
  }

  // --- ELECTRONICS & APPLIANCES ---
  if (vertical === 'electronics') {
    if (n.includes('tv')) {
      return `
        <ellipse cx="200" cy="232" rx="110" ry="10" fill="#0F172A" fill-opacity="0.18"/>
        <rect x="62" y="64" width="276" height="150" rx="8" fill="#0F172A"/>
        <defs><linearGradient id="qled" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#2563EB"/><stop offset="50%" stop-color="#7C3AED"/><stop offset="100%" stop-color="#EA580C"/></linearGradient></defs>
        <rect x="70" y="72" width="260" height="134" rx="4" fill="url(#qled)"/>
        <polygon points="70,206 140,128 198,176 250,114 330,206" fill="#0F172A" fill-opacity="0.45"/>
        <text x="200" y="136" text-anchor="middle" font-family="system-ui,sans-serif" font-size="16" font-weight="800" fill="#FFFFFF">4K QLED HDR</text>
        <line x1="160" y1="226" x2="240" y2="226" stroke="#334155" stroke-width="6" stroke-linecap="round"/>`;
    }
    if (n.includes('headphone')) {
      return `
        <ellipse cx="200" cy="236" rx="74" ry="11" fill="#0F172A" fill-opacity="0.16"/>
        <path d="M126 154 C126 86 274 86 274 154" fill="none" stroke="#1E293B" stroke-width="14" stroke-linecap="round"/>
        <rect x="108" y="140" width="32" height="66" rx="14" fill="#0F172A" stroke="#2563EB" stroke-width="3"/>
        <rect x="260" y="140" width="32" height="66" rx="14" fill="#0F172A" stroke="#2563EB" stroke-width="3"/>`;
    }
    if (n.includes('ac')) {
      return `
        <rect x="66" y="88" width="268" height="86" rx="14" fill="#FFFFFF" stroke="#1E3A8A" stroke-width="2.5"/>
        <line x1="86" y1="148" x2="314" y2="148" stroke="#38BDF8" stroke-width="4" stroke-linecap="round"/>
        <rect x="264" y="106" width="44" height="22" rx="6" fill="#0F172A"/>
        <text x="286" y="121" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" font-weight="800" fill="#38BDF8">18°C</text>`;
    }
    if (n.includes('keyboard')) {
      return `
        <rect x="64" y="96" width="272" height="94" rx="12" fill="#1E293B" stroke="#0F172A" stroke-width="2.5"/>
        ${[0, 1, 2, 3].map((r) => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((c) => `<rect x="${78 + c * 25}" y="${110 + r * 18}" width="20" height="13" rx="3" fill="${(r + c) % 7 === 0 ? '#EA580C' : '#E2E8F0'}"/>`).join('')).join('')}`;
    }
    return `
      <ellipse cx="200" cy="236" rx="76" ry="12" fill="#0F172A" fill-opacity="0.16"/>
      <rect x="136" y="72" width="128" height="148" rx="16" fill="#0F172A" stroke="#2563EB" stroke-width="2.5"/>
      <circle cx="200" cy="134" r="28" fill="#2563EB" fill-opacity="0.25" stroke="#60A5FA" stroke-width="3"/>
      <text x="200" y="139" text-anchor="middle" font-family="ui-monospace,monospace" font-size="12" font-weight="800" fill="#FFFFFF">${unitTag || 'PRO TECH'}</text>`;
  }

  // --- PHARMACY & WELLNESS ---
  if (vertical === 'pharmacy') {
    if (n.includes('strip') || n.includes('paracetamol') || n.includes('vitamin')) {
      return `
        <rect x="108" y="66" width="184" height="148" rx="14" fill="#E2E8F0" stroke="#0F766E" stroke-width="2.5"/>
        ${[0, 1, 2, 3, 4].map((c) => [0, 1, 2].map((r) => `<ellipse cx="${134 + c * 33}" cy="${98 + r * 42}" rx="11" ry="14" fill="#FFFFFF" stroke="#0D9488" stroke-width="2"/>`).join('')).join('')}`;
    }
    if (n.includes('bp monitor') || n.includes('thermometer')) {
      return `
        <rect x="128" y="66" width="144" height="156" rx="18" fill="#FFFFFF" stroke="#0F766E" stroke-width="2.5"/>
        <rect x="148" y="88" width="104" height="62" rx="8" fill="#CCFBF1" stroke="#0F766E" stroke-width="1.5"/>
        <text x="200" y="118" text-anchor="middle" font-family="ui-monospace,monospace" font-size="18" font-weight="800" fill="#0F766E">${n.includes('bp') ? '118/78' : '36.6°C'}</text>
        <text x="200" y="138" text-anchor="middle" font-family="system-ui,sans-serif" font-size="9" font-weight="700" fill="#115E59">CLINICAL GRADE</text>
        <circle cx="200" cy="186" r="16" fill="#0D9488"/>`;
    }
    return `
      <rect x="126" y="68" width="148" height="154" rx="18" fill="#FFFFFF" stroke="#0F766E" stroke-width="2.5"/>
      <rect x="184" y="96" width="32" height="72" rx="6" fill="#0D9488"/>
      <rect x="164" y="116" width="72" height="32" rx="6" fill="#0D9488"/>
      <text x="200" y="200" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" font-weight="800" fill="#0F766E">${unitTag || 'PHARMA CARE'}</text>`;
  }

  // Custom default
  return `
    <rect x="126" y="68" width="148" height="150" rx="18" fill="#FFFFFF" stroke="#059669" stroke-width="3"/>
    <circle cx="200" cy="143" r="38" fill="#ECFDF5" stroke="#059669" stroke-width="3"/>
    <text x="200" y="148" text-anchor="middle" font-family="ui-monospace,monospace" font-size="12" font-weight="800" fill="#065F46">${escapeXml(sku)}</text>`;
}

function renderBackPanel(name: string, sku: string, category: string, vertical: string): string {
  const shortName = escapeXml(name.slice(0, 28));
  const shortCat = escapeXml(category.slice(0, 24));
  const unitTag = escapeXml(extractWeightOrSize(name) || 'Standard Unit');
  return `
    <rect x="88" y="42" width="224" height="196" rx="14" fill="#FFFFFF" stroke="#334155" stroke-width="2.5"/>
    <rect x="88" y="42" width="224" height="32" rx="10" fill="#0F172A"/>
    <text x="200" y="62" text-anchor="middle" font-family="ui-monospace,monospace" font-size="10.5" font-weight="700" fill="#34D399">BACK PANEL · SPECIFICATIONS</text>
    <text x="104" y="94" font-family="system-ui,sans-serif" font-size="11.5" font-weight="800" fill="#0F172A">${shortName}</text>
    <line x1="104" y1="104" x2="296" y2="104" stroke="#CBD5E1" stroke-width="1"/>
    <text x="104" y="122" font-family="ui-monospace,monospace" font-size="9.5" fill="#334155">SKU: ${escapeXml(sku)}   |   UNIT: ${unitTag}</text>
    <text x="104" y="138" font-family="ui-monospace,monospace" font-size="9.5" fill="#334155">CAT: ${shortCat}</text>
    <text x="104" y="154" font-family="ui-monospace,monospace" font-size="9.5" fill="#334155">GRADE: ${vertical === 'plywood' ? 'IS:710 / BWP Core' : vertical === 'electronics' ? 'HDMI / Warranty Verified' : 'Quality Batch Inspected'}</text>
    <rect x="104" y="170" width="192" height="50" rx="6" fill="#F8FAFC" stroke="#CBD5E1"/>
    ${Array.from({ length: 28 }, (_, i) => `<rect x="${118 + i * 6}" y="178" width="${(i % 3) + 1.5}" height="24" fill="#0F172A"/>`).join('')}
    <text x="200" y="213" text-anchor="middle" font-family="ui-monospace,monospace" font-size="8.5" fill="#475569">${escapeXml(sku)}-VERIFIED-REAR</text>`;
}

function renderSideProfile(side: 'left' | 'right', name: string, vertical: string, sku: string): string {
  const isLeft = side === 'left';
  const label = isLeft ? 'LEFT ELEVATION PROFILE' : 'RIGHT ELEVATION PROFILE';
  const unitTag = escapeXml(extractWeightOrSize(name) || '3D Depth');
  const isSheet = vertical === 'plywood';

  if (isSheet) {
    // Realistic multi-ply laminated veneer edge cross-section
    return `
      <rect x="156" y="42" width="88" height="196" rx="6" fill="#78350F" stroke="#451A03" stroke-width="2.5"/>
      ${Array.from({ length: 11 }, (_, i) => `<rect x="${162 + i * 7.2}" y="48" width="4" height="184" fill="${i % 2 === 0 ? '#FDE68A' : '#B45309'}"/>`).join('')}
      <rect x="82" y="122" width="236" height="30" rx="8" fill="#0F172A" fill-opacity="0.9"/>
      <text x="200" y="141" text-anchor="middle" font-family="ui-monospace,monospace" font-size="10" font-weight="700" fill="#FDE68A">${label} · MULTI-PLY CORE</text>`;
  }

  return `
    <ellipse cx="200" cy="240" rx="54" ry="10" fill="#0F172A" fill-opacity="0.16"/>
    <rect x="152" y="48" width="96" height="186" rx="14" fill="#FFFFFF" stroke="#0F172A" stroke-width="2.5"/>
    <rect x="166" y="64" width="68" height="154" rx="8" fill="#F1F5F9" stroke="#CBD5E1"/>
    <line x1="${isLeft ? 166 : 234}" y1="64" x2="${isLeft ? 166 : 234}" y2="218" stroke="#047857" stroke-width="5"/>
    <rect x="92" y="114" width="216" height="44" rx="10" fill="#0F172A" fill-opacity="0.92"/>
    <text x="200" y="133" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9.5" font-weight="700" fill="#34D399">${label}</text>
    <text x="200" y="149" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9.5" fill="#FFFFFF">${escapeXml(sku)} · ${unitTag}</text>`;
}

export function renderProductSvg(
  vertical: string,
  sku: string,
  category: string,
  name: string,
  side: ProductSide = 'front'
): string {
  const bgMap: Record<string, [string, string]> = {
    supermarket: ['#F0FDF4', '#DCFCE7'],
    plywood: ['#FFFBEB', '#FEF3C7'],
    furniture: ['#F8FAFC', '#E2E8F0'],
    electronics: ['#EFF6FF', '#DBEAFE'],
    pharmacy: ['#F0FDFA', '#CCFBF1'],
    custom: ['#F8FAFC', '#E2E8F0'],
  };
  const [bg1, bg2] = bgMap[vertical] ?? bgMap.custom;

  const inner =
    side === 'back'
      ? renderBackPanel(name, sku, category, vertical)
      : side === 'left' || side === 'right'
        ? renderSideProfile(side, name, vertical, sku)
        : renderFrontIllustration(name, vertical, sku);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 280" width="400" height="280">
  <defs>
    <radialGradient id="studio" cx="50%" cy="45%" r="65%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="55%" stop-color="${bg1}"/>
      <stop offset="100%" stop-color="${bg2}"/>
    </radialGradient>
  </defs>
  <rect width="400" height="280" fill="url(#studio)"/>
  ${inner}
</svg>`;
}

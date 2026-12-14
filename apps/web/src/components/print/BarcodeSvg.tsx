import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/**
 * Deterministic crisp vector barcode SVG for thermal POS receipts and labels.
 */
export const BarcodeSvg: React.FC<{
  value: string;
  height?: number;
  className?: string;
}> = ({ value, height = 42, className = '' }) => {
  const clean = (value || 'AURELIA').toUpperCase();
  const bars: Array<{ x: number; w: number }> = [];
  let cursor = 4;

  // Start guard
  bars.push({ x: cursor, w: 2 });
  cursor += 4;
  bars.push({ x: cursor, w: 1 });
  cursor += 3;

  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i);
    for (let bit = 0; bit < 4; bit++) {
      const w = ((code >> bit) & 1) === 1 ? 2.5 : 1.1;
      const gap = ((code >> (bit + 3)) & 1) === 1 ? 2.2 : 1.2;
      bars.push({ x: cursor, w });
      cursor += w + gap;
    }
  }

  // Stop guard
  bars.push({ x: cursor, w: 1 });
  cursor += 3;
  bars.push({ x: cursor, w: 2 });
  cursor += 6;

  return (
    <svg
      viewBox={`0 0 ${cursor} ${height + 14}`}
      className={`w-full max-w-[220px] ${className}`}
      role="img"
      aria-label={`Barcode ${clean}`}
    >
      <rect width={cursor} height={height + 14} fill="#FFFFFF" />
      {bars.map((b, idx) => (
        <rect key={idx} x={b.x} y={2} width={b.w} height={height} fill="#000000" />
      ))}
      <text
        x={cursor / 2}
        y={height + 12}
        textAnchor="middle"
        fontFamily="JetBrains Mono, monospace"
        fontSize="8.5"
        fontWeight="600"
        fill="#000000"
      >
        {clean}
      </text>
    </svg>
  );
};

export const QrSvg: React.FC<{
  value: string;
  size?: number;
  className?: string;
}> = ({ value, size = 86, className = '' }) => {
  const [svgMarkup, setSvgMarkup] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toString(value, {
      type: 'svg',
      margin: 1,
      width: size,
      color: { dark: '#000000', light: '#FFFFFF' },
    })
      .then((str) => {
        if (active) setSvgMarkup(str);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!svgMarkup) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`bg-slate-100 rounded border border-slate-200 ${className}`}
      />
    );
  }

  return (
    <div
      className={`inline-block bg-white p-1 border border-slate-200 rounded ${className}`}
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
};

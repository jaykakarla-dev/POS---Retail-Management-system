import React, { useMemo, useState } from 'react';
import {
  Box,
  ChevronLeft,
  ChevronRight,
  Images,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Product } from '@aurelia/shared';

export const Product3DViewer: React.FC<{ product: Product }> = ({ product }) => {
  const gallery = useMemo(() => {
    const raw =
      product.galleryImages && product.galleryImages.length > 0
        ? product.galleryImages
        : product.sideImages
          ? [
              product.sideImages.front,
              product.sideImages.back,
              product.sideImages.left,
              product.sideImages.right,
            ]
          : [product.imageUrl];
    const normalized = raw.filter(Boolean).slice(0, 4);
    while (normalized.length < 4) {
      normalized.push(normalized[normalized.length - 1] ?? product.imageUrl);
    }
    return normalized;
  }, [product]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [viewMode, setViewMode] = useState<'photos' | '3d'>('photos');
  const [zoom, setZoom] = useState(1);

  const hasUploaded3d = Boolean(product.model3dUrl);
  const currentUrl =
    viewMode === '3d' && product.model3dUrl ? product.model3dUrl : gallery[activeIdx] ?? product.imageUrl;

  function stepPhoto(delta: number) {
    setZoom(1);
    setViewMode('photos');
    setActiveIdx((prev) => (prev + delta + gallery.length) % gallery.length);
  }

  return (
    <div className="product-gallery space-y-3"
      onKeyDown={event => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault();
          const delta = event.key === 'ArrowRight' ? 1 : -1;
          stepPhoto(delta);
          const thumbnails = event.currentTarget.querySelectorAll<HTMLButtonElement>('button[aria-pressed]');
          if (Array.from(thumbnails).includes(event.target as HTMLButtonElement)) {
            thumbnails[(activeIdx + delta + gallery.length) % gallery.length]?.focus();
          }
        }
      }}>
      {/* Main Studio Photo / Uploaded 3D Viewer */}
      <div className="relative rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden">
        <div className="photo-tools">
          <div aria-live="polite" aria-atomic="true" className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/85 text-white px-3 py-1 text-[11px] font-semibold">
            {viewMode === '3d' ? (
              <>
                <Box className="w-3.5 h-3.5 text-emerald-400" />
                3D preview
              </>
            ) : (
              <>
                <Images className="w-3.5 h-3.5 text-emerald-400" />
                Photo {activeIdx + 1} of {gallery.length}
              </>
            )}
          </div>

          <div className="flex items-center gap-1">
            {hasUploaded3d && (
              <button
                type="button"
                onClick={() => setViewMode((m) => (m === '3d' ? 'photos' : '3d'))}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold shadow-xs cursor-pointer flex items-center gap-1 ${
                  viewMode === '3d'
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white/95 text-slate-800 border-slate-200 hover:bg-white'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                {viewMode === '3d' ? 'Photos' : '3D View'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.25).toFixed(2))))}
              aria-label="Zoom in" disabled={zoom >= 2.2}
              className="p-2 rounded-lg bg-white/95 border border-slate-200 text-slate-700 hover:bg-white shadow-xs cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
              aria-label="Zoom out" disabled={zoom <= 1}
              className="p-2 rounded-lg bg-white/95 border border-slate-200 text-slate-700 hover:bg-white shadow-xs cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <div className="relative h-[230px] sm:h-[300px] md:h-[320px] flex items-center justify-center bg-white overflow-hidden">
          <img
            src={currentUrl}
            alt={`${product.name} — ${viewMode === '3d' ? '3D preview' : 'view ' + (activeIdx + 1)}`}
            className="w-full h-full object-contain transition-transform duration-200 select-none"
            style={{ transform: `scale(${zoom})` }}
          />

          <button
            type="button"
            onClick={() => stepPhoto(-1)}
            aria-label="Previous product photo"
            className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/90 hover:bg-white border border-slate-200 text-slate-800 shadow-sm cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => stepPhoto(1)}
            aria-label="Next product photo"
            className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/90 hover:bg-white border border-slate-200 text-slate-800 shadow-sm cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div>
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="Product photos">
          {gallery.map((imgSrc, idx) => {
            const active = viewMode === 'photos' && activeIdx === idx;
            return (
              <button
                key={`${imgSrc}-${idx}`}
                type="button"
                onClick={() => {
                  setViewMode('photos');
                  setActiveIdx(idx);
                  setZoom(1);
                }}
                aria-pressed={active}
                aria-label={`View photo ${idx + 1} of ${product.name}`}
                className={`rounded-xl border p-1 bg-white text-center transition cursor-pointer overflow-hidden ${
                  active
                    ? 'border-emerald-600 ring-2 ring-emerald-500/30'
                    : 'border-slate-200 hover:border-slate-400'
                }`}
              >
                <div className="w-full h-16 rounded-lg bg-slate-100 overflow-hidden">
                  <img
                    src={imgSrc}
                    alt={`${product.name} gallery ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

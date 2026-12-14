import React, { useEffect, useRef, useState } from 'react';
import { Barcode, Camera, CheckCircle2, ScanLine, Search, X } from 'lucide-react';
import type { Product } from '@aurelia/shared';

interface BarcodeScannerModalProps {
  products: Product[];
  title?: string;
  subtitle?: string;
  allowUnknownBarcode?: boolean;
  onScanMatched: (product: Product) => void;
  onScanUnknown?: (barcode: string) => void;
  onClose: () => void;
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  products,
  title = 'Barcode Scanner',
  subtitle = 'Scan via device camera, USB/Bluetooth scanner, or enter barcode/SKU',
  allowUnknownBarcode = false,
  onScanMatched,
  onScanUnknown,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraNote, setCameraNote] = useState<string>('Ready for scanner gun or manual entry');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let rafId = 0;
    let active = true;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraNote('Camera API not available in this browser — use USB scanner or Quick Scan below.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setCameraActive(true);
          setCameraNote('Camera live — hold barcode steady inside frame');
        }

        const BarcodeDetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts: { formats: string[] }) => {
              detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
            };
          }
        ).BarcodeDetector;

        if (BarcodeDetectorCtor && videoRef.current) {
          const detector = new BarcodeDetectorCtor({
            formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'qr_code'],
          });
          const tick = async () => {
            if (!active || !videoRef.current) return;
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes.length > 0 && codes[0].rawValue) {
                handleLookup(codes[0].rawValue);
                return;
              }
            } catch {
              // continue scanning
            }
            rafId = requestAnimationFrame(tick);
          };
          rafId = requestAnimationFrame(tick);
        }
      } catch {
        setCameraNote('Camera permission not granted — use hardware scanner or Quick Scan below.');
      }
    }

    startCamera();
    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleLookup(code: string) {
    const clean = code.trim().toLowerCase();
    if (!clean) return;
    setErrorMsg(null);
    const match = products.find(
      (p) => p.barcode.toLowerCase() === clean || p.sku.toLowerCase() === clean
    );
    if (match) {
      onScanMatched(match);
      setManualCode('');
      return;
    }
    if (allowUnknownBarcode && onScanUnknown) {
      onScanUnknown(code.trim());
      return;
    }
    setErrorMsg(`No product found matching barcode "${code.trim()}".`);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ScanLine className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="font-heading font-bold text-sm">{title}</h3>
              <p className="text-[11px] text-slate-300">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Camera Frame */}
          <div className="relative h-44 rounded-xl bg-slate-950 overflow-hidden flex flex-col items-center justify-center text-slate-300 border border-slate-800">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
            />
            {!cameraActive && (
              <div className="text-center px-4 space-y-1.5">
                <Camera className="w-8 h-8 text-emerald-400 mx-auto" />
                <div className="font-semibold text-white">Scanner Ready</div>
                <div className="text-[11px] text-slate-400">{cameraNote}</div>
              </div>
            )}
            <div className="pointer-events-none absolute inset-4 border-2 border-dashed border-emerald-400/50 rounded-lg" />
          </div>

          {/* Hardware Gun / Manual Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleLookup(manualCode);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Barcode className="w-4 h-4 text-emerald-700 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={inputRef}
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Scan or type barcode / SKU (e.g. 8901001000011)..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer inline-flex items-center gap-1"
            >
              <Search className="w-3.5 h-3.5" />
              Scan
            </button>
          </form>

          {errorMsg && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-red-800 font-medium">
              {errorMsg}
            </div>
          )}

          {/* Quick-Tap Store Barcodes (instant test/demo scan) */}
          <div className="space-y-2">
            <div className="font-bold text-slate-700 uppercase tracking-wider text-[10.5px]">
              Quick Tap Barcode to Simulate Scan
            </div>
            <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto custom-scrollbar pr-1">
              {products.slice(0, 8).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleLookup(p.barcode)}
                  className="text-left p-2 rounded-lg border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/60 transition cursor-pointer"
                >
                  <div className="flex items-center justify-between font-mono text-[10px] text-emerald-800 font-bold">
                    <span>{p.barcode}</span>
                    <CheckCircle2 className="w-3 h-3" />
                  </div>
                  <div className="font-semibold text-[11px] text-slate-900 truncate mt-0.5">
                    {p.name}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

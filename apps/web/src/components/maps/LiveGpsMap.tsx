import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { Compass, Gauge, MapPin, Navigation, Radio } from 'lucide-react';
import type { DeliveryAssignment } from '@aurelia/shared';

interface LiveGpsMapProps {
  delivery: DeliveryAssignment;
  heightClass?: string;
  showTelemetry?: boolean;
}

/**
 * Custom offline-resilient canvas tile layer that renders subtle metric grid lines & coordinates
 * underneath OpenStreetMap tiles so the map remains crisp even if external tiles fail/timeout.
 */
function createResilientBackdropLayer(): L.GridLayer {
  const Grid = L.GridLayer.extend({
    createTile(coords: L.Coords) {
      const tile = document.createElement('canvas');
      const size = this.getTileSize();
      tile.width = size.x;
      tile.height = size.y;
      const ctx = tile.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#F1F5F9';
        ctx.fillRect(0, 0, size.x, size.y);
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1;
        for (let i = 0; i <= size.x; i += 64) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, size.y);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i);
          ctx.lineTo(size.x, i);
          ctx.stroke();
        }
        ctx.fillStyle = '#94A3B8';
        ctx.font = '10px JetBrains Mono, monospace';
        ctx.fillText(`${coords.z}/${coords.x}/${coords.y}`, 8, 16);
      }
      return tile;
    },
  });
  return new (Grid as unknown as new () => L.GridLayer)();
}

export const LiveGpsMap: React.FC<LiveGpsMapProps> = ({
  delivery,
  heightClass = 'h-72',
  showTelemetry = true,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<{
    routeLine?: L.Polyline;
    trailLine?: L.Polyline;
    accuracyCircle?: L.Circle;
    driverMarker?: L.Marker;
    originMarker?: L.Marker;
    destMarker?: L.Marker;
  }>({});

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      zoomControl: true,
      attributionControl: false,
    }).setView([delivery.currentLat, delivery.currentLng], 14);

    createResilientBackdropLayer().addTo(map);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      crossOrigin: true,
    }).addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layersRef.current = {};
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layers = layersRef.current;

    // Remove previous overlays cleanly
    Object.values(layers).forEach((layer) => layer?.remove());

    const originIcon = L.divIcon({
      className: '',
      html: `<div style="background:#047857;color:#fff;width:28px;height:28px;border-radius:9999px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.3);font-weight:700;font-size:11px;">S</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    const destIcon = L.divIcon({
      className: '',
      html: `<div style="background:#0F172A;color:#fff;width:30px;height:30px;border-radius:9999px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.35);font-weight:700;font-size:11px;">C</div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    });

    const driverIcon = L.divIcon({
      className: '',
      html: `<div style="transform:rotate(${delivery.headingDeg}deg);background:#EA580C;color:#fff;width:34px;height:34px;border-radius:9999px;display:flex;align-items:center;justify-content:center;border:3px solid #fff;box-shadow:0 0 0 4px rgba(234,88,12,0.28),0 4px 12px rgba(0,0,0,0.35);">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L19 21L12 17L5 21L12 2Z"/></svg>
      </div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });

    layers.originMarker = L.marker([delivery.originLat, delivery.originLng], { icon: originIcon })
      .bindPopup(`<b>Store Pickup:</b> ${delivery.storeName}`)
      .addTo(map);

    layers.destMarker = L.marker([delivery.destLat, delivery.destLng], { icon: destIcon })
      .bindPopup(`<b>Drop-off:</b> ${delivery.customerName}<br/>${delivery.deliveryAddress}`)
      .addTo(map);

    // Remaining route dashed line
    layers.routeLine = L.polyline(
      [
        [delivery.currentLat, delivery.currentLng],
        [delivery.destLat, delivery.destLng],
      ],
      { color: '#2563EB', weight: 3, dashArray: '6 8', opacity: 0.75 }
    ).addTo(map);

    // Recorded GPS breadcrumb trail
    const trailCoords: L.LatLngExpression[] =
      delivery.trackHistory && delivery.trackHistory.length > 0
        ? delivery.trackHistory.map((p) => [p.lat, p.lng])
        : [
            [delivery.originLat, delivery.originLng],
            [delivery.currentLat, delivery.currentLng],
          ];
    layers.trailLine = L.polyline(trailCoords, {
      color: '#059669',
      weight: 4,
      opacity: 0.9,
    }).addTo(map);

    // Accuracy circle in meters
    layers.accuracyCircle = L.circle([delivery.currentLat, delivery.currentLng], {
      radius: Math.max(8, delivery.accuracyMeters),
      color: '#EA580C',
      fillColor: '#EA580C',
      fillOpacity: 0.14,
      weight: 1.5,
    }).addTo(map);

    layers.driverMarker = L.marker([delivery.currentLat, delivery.currentLng], { icon: driverIcon })
      .bindPopup(
        `<b>${delivery.driverName}</b> (${delivery.vehicleNo})<br/>Speed: ${delivery.speedKmh.toFixed(
          1
        )} km/h · Accuracy: ±${delivery.accuracyMeters.toFixed(1)}m`
      )
      .addTo(map);

    const bounds = L.latLngBounds([
      [delivery.originLat, delivery.originLng],
      [delivery.currentLat, delivery.currentLng],
      [delivery.destLat, delivery.destLng],
    ]);
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
  }, [delivery]);

  return (
    <div className="rounded-xl overflow-hidden border border-slate-200 bg-white shadow-xs">
      <div ref={containerRef} className={`w-full ${heightClass} z-0`} />

      {showTelemetry && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 bg-slate-900 text-white text-xs">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <div className="text-[10px] text-slate-400">GPS Accuracy</div>
              <div className="font-mono font-semibold">±{delivery.accuracyMeters.toFixed(1)} m</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 text-orange-400 shrink-0" />
            <div>
              <div className="text-[10px] text-slate-400">Live Speed</div>
              <div className="font-mono font-semibold">{delivery.speedKmh.toFixed(1)} km/h</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-sky-400 shrink-0" />
            <div>
              <div className="text-[10px] text-slate-400">Heading</div>
              <div className="font-mono font-semibold">{delivery.headingDeg}°</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Navigation className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <div className="text-[10px] text-slate-400">Remaining / ETA</div>
              <div className="font-mono font-semibold">
                {delivery.distanceRemainingKm} km · {delivery.etaMinutes}m
              </div>
            </div>
          </div>
          <div className="col-span-2 sm:col-span-4 flex items-center justify-between pt-2 border-t border-slate-800 font-mono text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-emerald-400" />
              {delivery.currentLat.toFixed(6)}, {delivery.currentLng.toFixed(6)}
            </span>
            <span>OTP: {delivery.otpCode}</span>
          </div>
        </div>
      )}
    </div>
  );
};

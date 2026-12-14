import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  ClipboardList,
  Compass,
  DollarSign,
  KeyRound,
  LogOut,
  MapPin,
  Navigation,
  PackageCheck,
  Phone,
  Play,
  QrCode,
  Radio,
  RotateCcw,
  ShieldCheck,
  Square,
  Store,
  Truck,
  User,
} from 'lucide-react';
import type { DeliveryAssignment, Driver } from '@aurelia/shared';
import { computeBearingDeg, round2 } from '@aurelia/shared';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { BrandMark, SplashScreen } from '../components/brand/AureliaBrand';
import { LiveGpsMap } from '../components/maps/LiveGpsMap';

type RiderTab = 'queue' | 'active' | 'earnings' | 'profile';

function getPickupSourceLabel(vertical?: string): string {
  if (vertical === 'supermarket') return 'Supermarket';
  if (vertical === 'plywood') return 'Timber Warehouse';
  if (vertical === 'furniture') return 'Furniture Showroom';
  return 'Store / Shop';
}

export const DeliveryAppPage: React.FC = () => {
  const { driverSession, loginRole, logoutRole } = useAuth();
  const [showSplash, setShowSplash] = useState(true);
  const [tab, setTab] = useState<RiderTab>('queue');

  // Rider Login Form State
  const [loginIdent, setLoginIdent] = useState('RDR-01');
  const [loginPin, setLoginPin] = useState('1111');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  // Driver & Deliveries Data
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryAssignment[]>([]);
  const [activeDelivery, setActiveDelivery] = useState<DeliveryAssignment | null>(null);

  // Pickup OTP & Customer OTP + Payment Collection
  const [pickupOtpInput, setPickupOtpInput] = useState('');
  const [customerOtpInput, setCustomerOtpInput] = useState('');
  const [collectedMethod, setCollectedMethod] = useState<'CASH' | 'UPI'>('CASH');
  const [collectedRef, setCollectedRef] = useState('');
  const [podNotes, setPodNotes] = useState('Handed over directly to customer');
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // GPS modes
  const [gpsMode, setGpsMode] = useState<'IDLE' | 'DEVICE_GPS' | 'SIMULATED_ROUTE'>('IDLE');
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string>('GPS standby');
  const watchIdRef = useRef<number | null>(null);
  const simTimerRef = useRef<number | null>(null);
  const simStepRef = useRef<number>(0);

  const driverId = driverSession?.user.driverId ?? 'drv-01';

  async function loadDriverData(targetDriverId: string) {
    const [drvs, dels] = await Promise.all([
      api.getDrivers(),
      api.getDeliveries({ driverId: targetDriverId }),
    ]);
    setDrivers(drvs.drivers);
    setDeliveries(dels.deliveries);
    setActiveDelivery((prev) => {
      if (prev) {
        const refreshed = dels.deliveries.find((d) => d.id === prev.id);
        if (refreshed) return refreshed;
      }
      return (
        dels.deliveries.find((d) => d.status !== 'DELIVERED') ?? dels.deliveries[0] ?? null
      );
    });
  }

  useEffect(() => {
    if (driverSession) {
      loadDriverData(driverId).catch(() => {});
    }
  }, [driverSession, driverId]);

  useEffect(() => {
    return () => {
      stopAllGps();
    };
  }, []);

  function stopAllGps() {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (simTimerRef.current !== null) {
      window.clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
    setGpsMode('IDLE');
    setGpsStatusMsg('GPS tracking paused');
  }

  function startRealDeviceGps() {
    if (!activeDelivery) return;
    stopAllGps();
    if (!navigator.geolocation) {
      setGpsStatusMsg('Browser Geolocation unavailable — use Live Route Sim');
      return;
    }

    setGpsMode('DEVICE_GPS');
    setGpsStatusMsg('Acquiring high-accuracy hardware GPS lock...');

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracyMeters = pos.coords.accuracy || 8;
        const speedKmh = pos.coords.speed !== null ? round2(pos.coords.speed * 3.6) : 0;
        const headingDeg =
          pos.coords.heading !== null && !Number.isNaN(pos.coords.heading)
            ? Math.round(pos.coords.heading)
            : computeBearingDeg(lat, lng, activeDelivery.destLat, activeDelivery.destLng);

        setGpsStatusMsg(
          `Hardware GPS Lock · ±${accuracyMeters.toFixed(1)}m · ${speedKmh.toFixed(1)} km/h`
        );
        try {
          const res = await api.postDeliveryGps(activeDelivery.id, {
            lat,
            lng,
            accuracyMeters,
            speedKmh,
            headingDeg,
          });
          setActiveDelivery(res.delivery);
        } catch {
          // retry next tick
        }
      },
      (err) => {
        setGpsStatusMsg(`GPS Sensor Error: ${err.message}`);
        setGpsMode('IDLE');
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
    );
  }

  function startSimulatedRouteGps() {
    if (!activeDelivery) return;
    stopAllGps();
    setGpsMode('SIMULATED_ROUTE');
    simStepRef.current = 0;

    const totalSteps = 10;
    const startLat = activeDelivery.currentLat;
    const startLng = activeDelivery.currentLng;
    const endLat = activeDelivery.destLat;
    const endLng = activeDelivery.destLng;

    const sendTick = async () => {
      simStepRef.current += 1;
      const t = Math.min(1, simStepRef.current / totalSteps);
      const jitterLat = (Math.random() - 0.5) * 0.00016;
      const jitterLng = (Math.random() - 0.5) * 0.00016;
      const lat = Number((startLat + (endLat - startLat) * t + jitterLat).toFixed(6));
      const lng = Number((startLng + (endLng - startLng) * t + jitterLng).toFixed(6));
      const headingDeg = computeBearingDeg(lat, lng, endLat, endLng);
      const speedKmh = t >= 1 ? 0 : round2(25 + Math.random() * 10);
      const accuracyMeters = round2(3.1 + Math.random() * 2.4);

      try {
        const res = await api.postDeliveryGps(activeDelivery.id, {
          lat,
          lng,
          accuracyMeters,
          speedKmh,
          headingDeg,
        });
        setActiveDelivery(res.delivery);
        setGpsStatusMsg(
          `Route Telemetry ${simStepRef.current}/${totalSteps} · ±${accuracyMeters}m · ${speedKmh} km/h`
        );
        if (t >= 1) {
          stopAllGps();
          setGpsStatusMsg('Arrived at customer address! Verify Customer OTP to complete.');
        }
      } catch {
        // ignore transient tick failure
      }
    };

    sendTick();
    simTimerRef.current = window.setInterval(sendTick, 2000);
  }

  async function handleAcceptDelivery(d: DeliveryAssignment) {
    setErrorMsg(null);
    setActionMsg(null);
    try {
      const { delivery } = await api.acceptDelivery(d.id);
      setActiveDelivery(delivery);
      setPickupOtpInput('');
      setTab('active');
      setActionMsg(`Accepted ${delivery.orderNumber}. Head to ${delivery.storeName} for pickup.`);
      await loadDriverData(driverId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Accept failed');
    }
  }

  async function handleConfirmPickup(e: React.FormEvent) {
    e.preventDefault();
    if (!activeDelivery) return;
    setErrorMsg(null);
    setActionMsg(null);
    try {
      const { delivery } = await api.confirmDeliveryPickup(activeDelivery.id, pickupOtpInput);
      setActiveDelivery(delivery);
      setPickupOtpInput('');
      setActionMsg(
        `Pickup confirmed ("Yes, product taken") from ${delivery.storeName}! Navigate to customer.`
      );
      await loadDriverData(driverId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid Store Pickup OTP');
    }
  }

  async function handleCompleteDelivery(e: React.FormEvent) {
    e.preventDefault();
    if (!activeDelivery) return;
    setErrorMsg(null);
    setActionMsg(null);
    const needsCod =
      activeDelivery.amountToCollect > 0 && activeDelivery.paymentStatus === 'COD_PENDING';
    try {
      const { delivery } = await api.completeDelivery(activeDelivery.id, {
        otpCode: customerOtpInput,
        podSignedBy: activeDelivery.customerName,
        podNotes,
        collectedMethod: needsCod ? collectedMethod : 'PREPAID',
        collectedRef: needsCod ? collectedRef || `${collectedMethod}-COLLECTED` : 'PREPAID',
      });
      stopAllGps();
      setActiveDelivery(delivery);
      setCustomerOtpInput('');
      setCollectedRef('');
      setActionMsg(
        `Order ${delivery.orderNumber} closed & delivered! Payout +₹${delivery.riderPayout} credited.`
      );
      await loadDriverData(driverId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Customer OTP / Payment check failed');
    }
  }

  const queueStats = useMemo(() => {
    const newOffers = deliveries.filter((d) => d.status === 'ASSIGNED');
    const inProgress = deliveries.filter((d) =>
      ['ACCEPTED', 'PICKED_UP', 'IN_TRANSIT', 'ARRIVING'].includes(d.status)
    );
    const completed = deliveries.filter((d) => d.status === 'DELIVERED');
    const totalEarned = completed.reduce((acc, d) => acc + d.riderPayout, 0);
    const totalCodCash = completed
      .filter((d) => d.collectedMethod === 'CASH')
      .reduce((acc, d) => acc + d.amountToCollect, 0);
    return { newOffers, inProgress, completed, totalEarned, totalCodCash };
  }, [deliveries]);

  const currentDriver = drivers.find((d) => d.id === driverId) ?? drivers[0];

  // Rider Login Screen
  if (!driverSession) {
    return (
      <div className="min-h-dvh bg-slate-950 py-3 px-2 sm:py-6 sm:px-4 flex flex-col items-center justify-center">
        {showSplash && (
          <SplashScreen
            variant="driver"
            durationMs={1000}
            onFinish={() => setShowSplash(false)}
          />
        )}
        <div className="w-full max-w-[430px] bg-slate-900 text-white rounded-2xl sm:rounded-[34px] shadow-2xl border sm:border-[6px] border-slate-800 p-4 sm:p-6 space-y-5">
          <div className="flex items-center gap-3">
            <BrandMark variant="driver" size={50} />
            <div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-orange-400">
                Aurelia Dispatch Rider App
              </div>
              <h1 className="font-heading text-2xl font-extrabold">Rider Sign In</h1>
            </div>
          </div>

          <p className="text-xs text-slate-300">
            Log in to see assigned deliveries, verify Store Pickup OTPs, transmit accurate GPS, and collect Customer OTP & COD payments.
          </p>

          {loginError && (
            <div className="rounded-xl bg-red-500/20 border border-red-400/40 px-3 py-2 text-xs text-red-200">
              {loginError}
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setLoginError(null);
              setLoggingIn(true);
              try {
                await loginRole('driver', loginIdent, loginPin, 'DRIVER');
              } catch (err) {
                setLoginError(err instanceof Error ? err.message : 'Login failed');
              } finally {
                setLoggingIn(false);
              }
            }}
            className="space-y-3 text-xs"
          >
            <label className="block space-y-1">
              <span className="font-semibold text-slate-300">Rider ID, Email or Phone</span>
              <input
                required
                value={loginIdent}
                onChange={(e) => setLoginIdent(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 font-mono text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-slate-300">Rider PIN</span>
              <input
                required
                type="password"
                value={loginPin}
                onChange={(e) => setLoginPin(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 font-mono text-white"
              />
            </label>
            <button
              type="submit"
              disabled={loggingIn}
              className="w-full min-h-[48px] rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              {loggingIn ? 'Signing In...' : 'Sign In & Go On Duty'}
            </button>
          </form>

          <div className="pt-3 border-t border-slate-800 space-y-2 text-xs">
            <div className="text-[10.5px] font-bold uppercase text-slate-400">
              Quick Demo Rider Profiles
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { name: 'Arjun', id: 'RDR-01', pin: '1111' },
                { name: 'Vikram', id: 'RDR-02', pin: '2222' },
                { name: 'Meera', id: 'RDR-03', pin: '3333' },
              ].map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setLoginIdent(r.id);
                    setLoginPin(r.pin);
                  }}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-left cursor-pointer"
                >
                  <div className="font-bold">{r.name}</div>
                  <div className="font-mono text-[10px] text-orange-300">{r.id} / {r.pin}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-slate-950 py-2 px-1.5 sm:py-4 sm:px-4 flex flex-col items-center">
      {showSplash && (
        <SplashScreen
          variant="driver"
          durationMs={1000}
          onFinish={() => setShowSplash(false)}
        />
      )}

      {/* Multi-Page Mobile Rider Device Shell */}
      <div className="w-full max-w-[430px] bg-slate-900 text-white rounded-2xl sm:rounded-[34px] shadow-2xl border sm:border-[6px] border-slate-800 overflow-hidden flex flex-col min-h-[calc(100dvh-8.5rem)] sm:min-h-[700px] sm:max-h-[min(860px,calc(100dvh-5rem))]">
        {/* Header */}
        <header className="bg-slate-950 px-4 pt-4 pb-3 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark variant="driver" size={34} />
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-widest text-orange-400">
                {driverSession.user.name} · {currentDriver?.vehicleNo ?? 'Courier'}
              </div>
              <div className="font-heading font-bold text-sm truncate">
                {deliveries.length} Deliveries · Earned ₹{queueStats.totalEarned}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={async () => {
                if (!currentDriver) return;
                await api.setDriverStatus(currentDriver.id, !currentDriver.isOnline);
                loadDriverData(driverId);
              }}
              className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                currentDriver?.isOnline
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {currentDriver?.isOnline ? 'ON DUTY' : 'OFFLINE'}
            </button>
            <button
              type="button"
              onClick={() => {
                stopAllGps();
                logoutRole('driver');
              }}
              title="Sign Out Rider"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-900/50 text-red-300 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Scrollable Multi-Page Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {actionMsg && (
            <div className="rounded-xl bg-emerald-500/20 border border-emerald-500/40 px-3 py-2 text-xs text-emerald-200">
              {actionMsg}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-xl bg-red-500/20 border border-red-500/40 px-3 py-2 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          {/* PAGE 1: DELIVERIES QUEUE & OFFERS */}
          {tab === 'queue' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-orange-600/20 border border-orange-500/30 p-2.5">
                  <div className="font-heading text-xl font-extrabold text-orange-300">
                    {queueStats.newOffers.length}
                  </div>
                  <div className="text-[10px] text-slate-300">New Offers</div>
                </div>
                <div className="rounded-xl bg-sky-600/20 border border-sky-500/30 p-2.5">
                  <div className="font-heading text-xl font-extrabold text-sky-300">
                    {queueStats.inProgress.length}
                  </div>
                  <div className="text-[10px] text-slate-300">Active Runs</div>
                </div>
                <div className="rounded-xl bg-emerald-600/20 border border-emerald-500/30 p-2.5">
                  <div className="font-heading text-xl font-extrabold text-emerald-300">
                    {queueStats.completed.length}
                  </div>
                  <div className="text-[10px] text-slate-300">Completed</div>
                </div>
              </div>

              <div className="space-y-2.5">
                {deliveries.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-2xl bg-slate-800/80 border border-slate-700 p-3.5 space-y-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-mono font-bold text-sm text-white">{d.orderNumber}</span>
                        <span className="ml-2 px-2 py-0.5 rounded-full bg-slate-900 text-orange-300 font-bold text-[10px]">
                          {d.status}
                        </span>
                      </div>
                      <span className="font-mono font-extrabold text-emerald-300">
                        Earn ₹{d.riderPayout}
                      </span>
                    </div>

                    <div className="space-y-1 text-slate-300">
                      <div className="flex items-center gap-1.5 font-semibold text-white">
                        <Store className="w-3.5 h-3.5 text-emerald-400" />
                        Pickup: {d.storeName} ({getPickupSourceLabel(d.storeVertical)})
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-orange-400" />
                        Drop: {d.customerName} — {d.deliveryAddress}
                      </div>
                      <div className="flex items-center justify-between pt-1 font-mono text-[11px]">
                        <span>{d.distanceRemainingKm} km · ETA {d.etaMinutes}m</span>
                        <span
                          className={
                            d.paymentStatus === 'COD_PENDING'
                              ? 'text-amber-300 font-bold'
                              : 'text-emerald-300'
                          }
                        >
                          {d.paymentStatus === 'COD_PENDING'
                            ? `Collect COD ₹${d.amountToCollect.toFixed(2)}`
                            : 'Prepaid Order'}
                        </span>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      {d.status === 'ASSIGNED' ? (
                        <button
                          type="button"
                          onClick={() => handleAcceptDelivery(d)}
                          className="w-full min-h-[44px] rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold cursor-pointer"
                        >
                          Accept Delivery & Go to Store
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            stopAllGps();
                            setActiveDelivery(d);
                            setTab('active');
                          }}
                          className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                        >
                          {d.status === 'DELIVERED' ? 'View Completed Summary' : 'Open Active Route'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PAGE 2: ACTIVE DELIVERY WORKFLOW (Pickup OTP -> GPS -> Customer OTP & Payment) */}
          {tab === 'active' && (
            <div className="space-y-4">
              {!activeDelivery ? (
                <div className="rounded-2xl bg-slate-800/70 p-8 text-center text-xs text-slate-400">
                  Select or accept a delivery from Queue first.
                </div>
              ) : (
                <>
                  {/* Order Banner */}
                  <div className="rounded-2xl bg-slate-800 border border-slate-700 p-3.5 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-sm">{activeDelivery.orderNumber}</span>
                      <span className="px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300 font-bold">
                        {activeDelivery.status}
                      </span>
                    </div>
                    <div className="text-slate-300">
                      {activeDelivery.storeName} → {activeDelivery.customerName}
                    </div>
                    <div className="flex justify-between font-mono pt-1 text-[11px]">
                      <span className="text-emerald-300">Payout: ₹{activeDelivery.riderPayout}</span>
                      <span className="text-amber-300">
                        {activeDelivery.paymentStatus === 'COD_PENDING'
                          ? `Collect ₹${activeDelivery.amountToCollect.toFixed(2)}`
                          : 'Prepaid'}
                      </span>
                    </div>
                  </div>

                  {/* STEP 1: STORE / WAREHOUSE PICKUP OTP ("Yes, product taken") */}
                  {(activeDelivery.status === 'ASSIGNED' || activeDelivery.status === 'ACCEPTED') && (
                    <form
                      onSubmit={handleConfirmPickup}
                      className="rounded-2xl bg-amber-950/50 border border-amber-500/40 p-4 space-y-3 text-xs"
                    >
                      <div className="font-bold text-amber-200 flex items-center gap-1.5 text-sm">
                        <Store className="w-4 h-4 text-amber-400" />
                        Pickup from {getPickupSourceLabel(activeDelivery.storeVertical)}
                      </div>
                      <p className="text-slate-300">
                        Ask the {getPickupSourceLabel(activeDelivery.storeVertical).toLowerCase()} person for the Pickup Handover OTP, then tap{' '}
                        <b>&quot;Yes, product taken&quot;</b>.
                      </p>
                      <div className="rounded-lg bg-slate-950/70 px-3 py-1.5 font-mono text-[11px] text-amber-300">
                        Store Desk Pickup OTP: {activeDelivery.pickupOtp}
                      </div>
                      <input
                        required
                        value={pickupOtpInput}
                        onChange={(e) => setPickupOtpInput(e.target.value)}
                        placeholder="Enter 4-digit Store Pickup OTP"
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-amber-500/40 font-mono text-white text-sm"
                      />
                      <button
                        type="submit"
                        className="w-full min-h-[46px] rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-sm cursor-pointer"
                      >
                        Yes, product taken
                      </button>
                    </form>
                  )}

                  {/* STEP 2: LIVE GPS MAP & NAVIGATION */}
                  <LiveGpsMap delivery={activeDelivery} heightClass="h-56" />

                  {['PICKED_UP', 'IN_TRANSIT', 'ARRIVING'].includes(activeDelivery.status) && (
                    <div className="rounded-2xl bg-slate-800/90 border border-slate-700 p-3.5 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-orange-300 flex items-center gap-1.5">
                          <Radio className={`w-4 h-4 ${gpsMode !== 'IDLE' ? 'animate-pulse text-emerald-400' : ''}`} />
                          GPS Telemetry
                        </span>
                        <span className="font-mono text-[10px] text-slate-300">{gpsStatusMsg}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={startRealDeviceGps}
                          className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-white cursor-pointer"
                        >
                          <Compass className="w-4 h-4" />
                          Device GPS
                        </button>
                        <button
                          type="button"
                          onClick={startSimulatedRouteGps}
                          className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 font-bold text-white cursor-pointer"
                        >
                          <Play className="w-4 h-4" />
                          Live Route Sim
                        </button>
                      </div>
                      {gpsMode !== 'IDLE' && (
                        <button
                          type="button"
                          onClick={stopAllGps}
                          className="w-full py-2 rounded-xl bg-slate-700 hover:bg-slate-600 font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Square className="w-3.5 h-3.5" />
                          Pause GPS Stream
                        </button>
                      )}
                    </div>
                  )}

                  {/* STEP 3: CUSTOMER OTP + PAYMENT COLLECTION + CLOSE ORDER */}
                  {activeDelivery.status === 'DELIVERED' ? (
                    <div className="rounded-2xl bg-emerald-900/40 border border-emerald-500/40 p-4 text-center space-y-1 text-xs">
                      <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                      <div className="font-heading font-bold text-sm text-emerald-200">
                        Order Closed & Delivered
                      </div>
                      <div className="text-slate-300">
                        Payment: {activeDelivery.paymentStatus} ({activeDelivery.collectedMethod ?? 'PREPAID'})
                      </div>
                    </div>
                  ) : (
                    ['PICKED_UP', 'IN_TRANSIT', 'ARRIVING'].includes(activeDelivery.status) && (
                      <form
                        onSubmit={handleCompleteDelivery}
                        className="rounded-2xl bg-slate-800/90 border border-emerald-500/40 p-4 space-y-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-emerald-300 flex items-center gap-1.5 text-sm">
                            <PackageCheck className="w-4 h-4" />
                            Customer Delivery & Payment
                          </span>
                          <a
                            href={`tel:${activeDelivery.customerPhone}`}
                            className="p-2 rounded-lg bg-emerald-600/20 text-emerald-300"
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </a>
                        </div>

                        {activeDelivery.amountToCollect > 0 &&
                          activeDelivery.paymentStatus === 'COD_PENDING' && (
                            <div className="rounded-xl bg-amber-950/60 border border-amber-500/40 p-3 space-y-2">
                              <div className="flex items-center justify-between font-bold text-amber-200">
                                <span className="flex items-center gap-1">
                                  <Banknote className="w-4 h-4" />
                                  Collect COD Payment:
                                </span>
                                <span className="font-mono text-base text-white">
                                  ₹{activeDelivery.amountToCollect.toFixed(2)}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => setCollectedMethod('CASH')}
                                  className={`py-2 rounded-lg font-bold border flex items-center justify-center gap-1 cursor-pointer ${
                                    collectedMethod === 'CASH'
                                      ? 'bg-emerald-600 border-emerald-500 text-white'
                                      : 'bg-slate-900 border-slate-700 text-slate-300'
                                  }`}
                                >
                                  <DollarSign className="w-3.5 h-3.5" />
                                  Cash Received
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCollectedMethod('UPI')}
                                  className={`py-2 rounded-lg font-bold border flex items-center justify-center gap-1 cursor-pointer ${
                                    collectedMethod === 'UPI'
                                      ? 'bg-emerald-600 border-emerald-500 text-white'
                                      : 'bg-slate-900 border-slate-700 text-slate-300'
                                  }`}
                                >
                                  <QrCode className="w-3.5 h-3.5" />
                                  UPI Paid
                                </button>
                              </div>
                              <input
                                value={collectedRef}
                                onChange={(e) => setCollectedRef(e.target.value)}
                                placeholder="Optional UPI Ref / Cash Note"
                                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 font-mono text-white"
                              />
                            </div>
                          )}

                        <div className="rounded-lg bg-slate-950/70 px-3 py-1.5 font-mono text-[11px] text-emerald-300">
                          Customer OTP (from Customer App): {activeDelivery.otpCode}
                        </div>

                        <input
                          required
                          value={customerOtpInput}
                          onChange={(e) => setCustomerOtpInput(e.target.value)}
                          placeholder="Enter 4-digit Customer Delivery OTP"
                          className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-600 font-mono text-white text-sm"
                        />
                        <input
                          value={podNotes}
                          onChange={(e) => setPodNotes(e.target.value)}
                          placeholder="Delivery POD notes"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                        />
                        <button
                          type="submit"
                          className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Truck className="w-4 h-4" />
                          {activeDelivery.amountToCollect > 0 &&
                          activeDelivery.paymentStatus === 'COD_PENDING'
                            ? `Collect ₹${activeDelivery.amountToCollect.toFixed(2)} & Close Order`
                            : 'Verify Customer OTP & Close Order'}
                        </button>
                      </form>
                    )
                  )}
                </>
              )}
            </div>
          )}

          {/* PAGE 3: EARNINGS & PAYOUTS */}
          {tab === 'earnings' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-gradient-to-br from-emerald-900 to-slate-900 border border-emerald-600/40 p-5">
                <div className="text-xs font-mono uppercase text-emerald-300">Total Rider Earnings</div>
                <div className="font-heading text-3xl font-extrabold text-white mt-1">
                  ₹{queueStats.totalEarned.toFixed(2)}
                </div>
                <div className="text-xs text-slate-300 mt-1">
                  {queueStats.completed.length} deliveries completed · COD Cash Holding: ₹{queueStats.totalCodCash.toFixed(2)}
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <h3 className="font-heading font-bold text-sm">Completed Run Ledger</h3>
                {queueStats.completed.length === 0 ? (
                  <div className="rounded-xl bg-slate-800/70 p-6 text-center text-slate-400">
                    Complete a delivery to see payout credits here.
                  </div>
                ) : (
                  queueStats.completed.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-xl bg-slate-800/80 border border-slate-700 p-3 flex items-center justify-between"
                    >
                      <div>
                        <div className="font-mono font-bold text-white">{d.orderNumber}</div>
                        <div className="text-slate-400">
                          {d.customerName} · {d.collectedMethod ?? 'PREPAID'}
                        </div>
                      </div>
                      <div className="font-mono font-bold text-emerald-300">+₹{d.riderPayout}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* PAGE 4: PROFILE & LOGOUT */}
          {tab === 'profile' && (
            <div className="space-y-4 text-xs">
              <div className="rounded-2xl bg-slate-800 border border-slate-700 p-4 space-y-2">
                <div className="flex items-center gap-3">
                  <BrandMark variant="driver" size={48} />
                  <div>
                    <div className="font-heading text-lg font-bold">{driverSession.user.name}</div>
                    <div className="font-mono text-orange-300">
                      {driverSession.user.staffCode ?? 'RIDER'} · {driverSession.user.phone}
                    </div>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-700 space-y-1 text-slate-300">
                  <div>Vehicle: {currentDriver?.vehicleType} ({currentDriver?.vehicleNo})</div>
                  <div>Email: {driverSession.user.email}</div>
                  <div className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    KYC & GPS Telemetry Verified
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowSplash(true)}
                className="w-full min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Replay Dispatch Splash Screen
              </button>

              <button
                type="button"
                onClick={() => {
                  stopAllGps();
                  logoutRole('driver');
                }}
                className="w-full min-h-[46px] rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Logout Rider Account
              </button>
            </div>
          )}
        </div>

        {/* Bottom Multi-Page Rider Nav */}
        <nav
          aria-label="Rider App Navigation"
          className="bg-slate-950 border-t border-slate-800 grid grid-cols-4 px-1 py-1.5 shrink-0"
        >
          {(
            [
              { id: 'queue', label: `Queue (${deliveries.length})`, icon: ClipboardList },
              { id: 'active', label: 'Active', icon: Navigation },
              { id: 'earnings', label: 'Earnings', icon: DollarSign },
              { id: 'profile', label: 'Profile', icon: User },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-bold transition cursor-pointer ${
                tab === item.id ? 'text-orange-400 bg-slate-900' : 'text-slate-400 hover:text-white'
              }`}
            >
              <item.icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
};

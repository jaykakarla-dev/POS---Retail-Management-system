import React, { useEffect, useRef, useState } from 'react';
import './auth.css';
import { useLocation } from 'react-router-dom';
import { KeyRound, LoaderCircle, LogIn, ShieldCheck, UserPlus, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BrandMark } from '../brand/AureliaBrand';

export function AccessPanel({ children, rider = false }: { children: React.ReactNode; rider?: boolean }) {
  return (
    <div className="auth-stage">
      <div className="auth-panel">
        <aside className="auth-cover">
          <div className="flex items-center gap-3 font-heading font-bold text-xl">
            <BrandMark variant={rider ? 'driver' : 'pos'} size={38} />
            AureliaPOS
          </div>
          <div className="auth-headline">
            {rider ? <>Ready for <br />your <em>route?</em></> : <>Welcome <br /><em>back.</em></>}
          </div>
          <svg viewBox="0 0 350 228" fill="none" stroke="#98d6b3" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
            <circle cx="253" cy="57" r="44" fill="#ffce75" stroke="none" />
            <path d="M10 210H340M35 220H110M203 220H295M40 63h22M51 52v22M304 108h14M311 101v14" />
            <path d="M73 210V58H277V210Z" fill="#064837" />
            <path d="M68 60V49H282V60ZM87 120H181V183H87ZM197 120H260V210H197ZM210 135H247V174H210Z" />
            <path d="M73 60L54 94H296L277 60M87 161H181M87 187H181M205 182V190" />
            {Array.from({ length: 9 }, (_, i) => (
              <path key={i} d={`M${73+i*22.67} 60 L${54+i*26.88} 94 v4 a13.44 13.44 0 0 0 26.88 0 v-4 L${73+(i+1)*22.67} 60 Z`}
                fill={i % 2 ? '#14644d' : '#bbebc1'} />
            ))}
            <path d="M96 161V140H116V161M100 140Q106 116 112 140M126 161V146H153V161M139 146V161M160 135l8-8M153 134l6-6M220 148l7-7" />
            <path d="M34 180H66L61 210H39ZM50 180Q18 162 23 139Q49 151 50 180ZM50 180Q45 140 63 127Q70 159 50 180ZM51 179Q58 158 76 158Q70 176 51 179Z" fill="#14644d" />
            <path d="M269 210V178H311V210ZM284 178V189H295V178M276 201H282" fill="#14644d" />
          </svg>
        </aside>
        <section className="auth-form">{children}</section>
      </div>
    </div>
  );
}

export const CustomerAuthModal: React.FC<{
  storeId?: string;
  promptMessage?: string | null;
  onSuccess?: (userId: string) => void;
  onClose: () => void;
}> = ({ storeId, promptMessage, onSuccess, onClose }) => {
  const { loginRole, registerCustomer } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('ananya@aureliapos.io');
  const [password, setPassword] = useState('customer123');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const pending = useRef<AbortController | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => {
      pending.current?.abort();
      panel.close();
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    pending.current = new AbortController();
    const { signal } = pending.current;
    try {
      const user = mode === 'login'
        ? await loginRole('customer', identifier, password, 'CUSTOMER', signal)
        : await registerCustomer({
          name,
          email: identifier,
          phone,
          password,
          storeId,
          address,
        }, signal);
      if (signal.aborted) return;
      onSuccess?.(user.id);
      onClose();
    } catch (err) {
      if (signal.aborted) return;
      setError(err instanceof TypeError ? 'Unable to connect. Check your connection and try again.' : err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="auth-dialog"
      onCancel={onClose}
      aria-label={mode === 'login' ? 'Customer Sign In' : 'Create Customer Account'}
    >
      <div className="auth-form space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BrandMark variant="customer" size={38} />
            <div>
              <h2 className="font-heading font-bold text-lg text-slate-900">
                {mode === 'login' ? 'Customer Sign In' : 'Create Customer Account'}
              </h2>
              <p className="text-xs text-slate-500">Shop, review orders and track deliveries.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customer login"
            className="p-3 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl text-xs font-bold">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`min-h-11 rounded-lg transition cursor-pointer ${
              mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (mode === 'register') return;
              setMode('register');
              setIdentifier('');
              setPassword('');
              setError(null);
            }}
            className={`min-h-11 rounded-lg transition cursor-pointer ${
              mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Register
          </button>
        </div>

        {promptMessage && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 font-semibold">
            {promptMessage}
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800 font-medium">
            {error}
          </div>
        )}

        <form aria-busy={busy} onInput={() => setError(null)} onSubmit={handleSubmit} className="space-y-3 text-xs">
          {mode === 'register' && (
            <>
              <label className="block space-y-1">
                <span>Full name</span>
                <input readOnly={busy}
                  autoComplete="name" minLength={2} maxLength={100}
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                />
              </label>
              <label className="block space-y-1">
                <span>Mobile phone</span>
                <input readOnly={busy}
                  autoComplete="tel" type="tel" minLength={5} maxLength={30}
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Mobile Phone (+91 ...)"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
                />
              </label>
            </>
          )}

          <label className="block space-y-1">
            <span>{mode === 'login' ? 'Email or phone' : 'Email address'}</span>
            <input readOnly={busy}
              autoComplete="username" minLength={2} maxLength={254} type={mode === 'login' ? 'text' : 'email'}
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={mode === 'login' ? 'Email or Phone' : 'Email Address'}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
            />
          </label>

          <label className="block space-y-1">
            <span>Password{mode === 'register' && ' (8 characters minimum)'}</span>
            <input readOnly={busy}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'register' ? 8 : 1} maxLength={100}
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
            />
          </label>

          {mode === 'register' && (
            <label className="block space-y-1">
              <span>Delivery address (optional)</span>
              <input readOnly={busy}
                autoComplete="street-address" maxLength={500}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Default Delivery Address (optional)"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
              />
            </label>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            {busy ? <LoaderCircle aria-hidden="true" className="w-4 h-4 motion-safe:animate-spin" /> : mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            <span aria-live="polite">{busy ? (mode === 'login' ? 'Signing in…' : 'Creating account…') : mode === 'login' ? 'Sign In to Storefront' : 'Create Account'}</span>
          </button>
        </form>

        {mode === 'login' && (
          <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between text-xs text-slate-600">
            <span>Demo account · Ananya Sharma</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setError(null);
                setIdentifier('ananya@aureliapos.io');
                setPassword('customer123');
              }}
              className="min-h-11 font-bold text-emerald-700 hover:underline cursor-pointer"
            >
              Fill Demo
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
};

export const PosLoginGate: React.FC<{ title?: string }> = ({ title }) => {
  const { loginRole } = useAuth();
  const { pathname } = useLocation();
  const area = pathname === '/erp' ? 'Back office' : pathname === '/mobile-pos' ? 'Mobile POS' : 'POS terminal';
  const [staffCode, setStaffCode] = useState('POS-01');
  const [pin, setPin] = useState('1234');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submitLogin(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await loginRole('pos', staffCode, pin, 'POS_CASHIER');
    } catch (err) {
      setError(err instanceof TypeError ? 'Unable to connect. Check your connection and try again.' : err instanceof Error ? err.message : 'POS authentication failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AccessPanel>
      <div className="space-y-5" aria-label={title}>
        <div>
          <div className="auth-kicker">{area}</div>
          <h1>Staff sign in</h1>
          <p>Enter your staff ID or email and register PIN.</p>
        </div>

        {error && (
          <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800 font-medium">
            {error}
          </div>
        )}

        <form aria-busy={busy} onInput={() => setError(null)} onSubmit={submitLogin} className="space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="font-bold text-slate-700">Staff ID or Email</span>
            <input readOnly={busy}
              required
              autoComplete="username" minLength={2} maxLength={254}
              value={staffCode}
              onChange={(e) => setStaffCode(e.target.value)}
              placeholder="POS-01 or kavya@freshmart.io"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="font-bold text-slate-700">Register PIN / Password</span>
            <input readOnly={busy}
              required
              type="password"
              autoComplete="current-password" maxLength={100}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="4-digit PIN"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-sm"
            />
          </label>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm flex items-center justify-center gap-2 shadow cursor-pointer"
          >
            {busy ? <LoaderCircle aria-hidden="true" className="w-4 h-4 motion-safe:animate-spin" /> : <KeyRound className="w-4 h-4" />}
            <span aria-live="polite">{busy ? 'Verifying staff PIN…' : pathname === '/erp' ? 'Open back office' : pathname === '/mobile-pos' ? 'Open mobile POS' : 'Unlock POS Terminal'}</span>
          </button>
        </form>

        <div className="pt-3 border-t border-slate-200 space-y-2">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
            Demo Staff Accounts
          </div>
          <div className="auth-demo grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setError(null);
                setStaffCode('POS-01');
                setPin('1234');
              }}
              aria-pressed={staffCode === 'POS-01'}
              className="p-3 rounded-xl text-left"
            >
              <div className="font-bold text-slate-900">Kavya M. (Cashier)</div>
              <div className="font-mono text-[10.5px] text-slate-500">POS-01 · PIN 1234</div>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setError(null);
                setStaffCode('MGR-01');
                setPin('9999');
              }}
              aria-pressed={staffCode === 'MGR-01'}
              className="p-3 rounded-xl text-left"
            >
              <div className="font-bold text-slate-900">Rohan V. (Manager)</div>
              <div className="font-mono text-[10.5px] text-slate-500">MGR-01 · PIN 9999</div>
            </button>
          </div>
        </div>
      </div>
    </AccessPanel>
  );
};

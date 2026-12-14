import React, { useState } from 'react';
import { KeyRound, LogIn, ShieldCheck, UserPlus, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BrandMark } from '../brand/AureliaBrand';

export const CustomerAuthModal: React.FC<{
  storeId?: string;
  promptMessage?: string | null;
  onSuccess?: () => void;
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        await loginRole('customer', identifier, password, 'CUSTOMER');
      } else {
        await registerCustomer({
          name,
          email: identifier,
          phone,
          password,
          storeId,
          address,
        });
      }
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Customer Sign In"
    >
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BrandMark variant="customer" size={38} />
            <div>
              <h2 className="font-heading font-bold text-lg text-slate-900">
                {mode === 'login' ? 'Customer Sign In' : 'Create Customer Account'}
              </h2>
              <p className="text-xs text-slate-500">Sync cart, loyalty points & live GPS orders</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customer login"
            className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`py-2 rounded-lg transition cursor-pointer ${
              mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setIdentifier('');
              setPassword('');
              setError(null);
            }}
            className={`py-2 rounded-lg transition cursor-pointer ${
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
          <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800 font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          {mode === 'register' && (
            <>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full Name"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
              />
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Mobile Phone (+91 ...)"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
              />
            </>
          )}

          <input
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder={mode === 'login' ? 'Email or Phone' : 'Email Address'}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
          />

          <input
            required
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
          />

          {mode === 'register' && (
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Default Delivery Address (optional)"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300"
            />
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            {mode === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            {busy ? 'Please wait...' : mode === 'login' ? 'Sign In to Storefront' : 'Create Account'}
          </button>
        </form>

        {mode === 'login' && (
          <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-600">
            <span>Demo: ananya@aureliapos.io / customer123</span>
            <button
              type="button"
              onClick={() => {
                setIdentifier('ananya@aureliapos.io');
                setPassword('customer123');
              }}
              className="font-bold text-emerald-700 hover:underline cursor-pointer"
            >
              Fill Demo
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export const PosLoginGate: React.FC<{ title?: string }> = ({ title }) => {
  const { loginRole } = useAuth();
  const [staffCode, setStaffCode] = useState('POS-01');
  const [pin, setPin] = useState('1234');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submitLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await loginRole('pos', staffCode, pin, 'POS_CASHIER');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'POS authentication failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-950 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-7 shadow-2xl border border-slate-200 space-y-5">
        <div className="flex items-center gap-3">
          <BrandMark variant="pos" size={48} />
          <div>
            <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-700">
              POS Register Security Gate
            </div>
            <h1 className="font-heading text-2xl font-extrabold text-slate-900">
              {title ?? 'Cashier & Manager Login'}
            </h1>
          </div>
        </div>

        <p className="text-xs text-slate-600">
          Sign in with your Staff ID or email and register PIN to open billing, cash drawer shifts, and thermal printing.
        </p>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800 font-medium">
            {error}
          </div>
        )}

        <form onSubmit={submitLogin} className="space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="font-bold text-slate-700">Staff ID or Email</span>
            <input
              required
              value={staffCode}
              onChange={(e) => setStaffCode(e.target.value)}
              placeholder="POS-01 or kavya@freshmart.io"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="font-bold text-slate-700">Register PIN / Password</span>
            <input
              required
              type="password"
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
            <KeyRound className="w-4 h-4" />
            {busy ? 'Verifying Staff PIN...' : 'Unlock POS Terminal'}
          </button>
        </form>

        <div className="pt-3 border-t border-slate-200 space-y-2">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
            Demo Staff Accounts
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setStaffCode('POS-01');
                setPin('1234');
              }}
              className="p-2.5 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 text-left cursor-pointer"
            >
              <div className="font-bold text-slate-900">Kavya M. (Cashier)</div>
              <div className="font-mono text-[10.5px] text-slate-500">POS-01 · PIN 1234</div>
            </button>
            <button
              type="button"
              onClick={() => {
                setStaffCode('MGR-01');
                setPin('9999');
              }}
              className="p-2.5 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 text-left cursor-pointer"
            >
              <div className="font-bold text-slate-900">Rohan V. (Manager)</div>
              <div className="font-mono text-[10.5px] text-slate-500">MGR-01 · PIN 9999</div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

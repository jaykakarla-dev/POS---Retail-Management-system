import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AuthUser, UserRole } from '@aurelia/shared';
import { api } from '../lib/api';

interface RoleSession {
  token: string;
  user: AuthUser;
}

interface AuthContextValue {
  checkingCustomer: boolean;
  customerSession: RoleSession | null;
  posSession: RoleSession | null;
  driverSession: RoleSession | null;
  loginRole: (
    slot: 'customer' | 'pos' | 'driver',
    identifier: string,
    password: string,
    expectedRole?: UserRole, signal?: AbortSignal
  ) => Promise<AuthUser>;
  registerCustomer: (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    storeId?: string;
    address?: string;
  }, signal?: AbortSignal) => Promise<AuthUser>;
  logoutRole: (slot: 'customer' | 'pos' | 'driver') => Promise<void>;
}

const STORAGE_KEYS = {
  customer: 'aurelia_auth_customer',
  pos: 'aurelia_auth_pos',
  driver: 'aurelia_auth_driver',
} as const;

function loadStored(key: string): { token: string } | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const token = JSON.parse(raw)?.token;
    return typeof token === 'string' && /^[a-f0-9]{48}$/.test(token) ? { token } : null;
  } catch {
    return null;
  }
}

function checkCancellation(session: RoleSession, signal?: AbortSignal) {
  if (!signal?.aborted) return;
  void api.logout(session.token).catch(() => {});
  throw new DOMException('Sign-in cancelled', 'AbortError');
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Never grant a role from a cached user object. Verify the token and role first.
  const [checkingCustomer, setCheckingCustomer] = useState(true);
  const [customerSession, setCustomerSession] = useState<RoleSession | null>(null);
  const [posSession, setPosSession] = useState<RoleSession | null>(null);
  const [driverSession, setDriverSession] = useState<RoleSession | null>(null);

  useEffect(() => {
    let active = true;
    const slots = [
      ['customer', setCustomerSession, ['CUSTOMER']],
      ['pos', setPosSession, ['POS_CASHIER', 'STORE_MANAGER']],
      ['driver', setDriverSession, ['DRIVER']],
    ] as const;
    function refresh(key?: string | null) {
      for (const [slot, setter, roles] of slots) {
        const storageKey = STORAGE_KEYS[slot];
        if (key && key !== storageKey) continue;
        const token = loadStored(storageKey)?.token;
        setter(null);
        if (slot === 'customer') setCheckingCustomer(!!token);
        if (!token) continue;
        const current = () => active && loadStored(storageKey)?.token === token;
        api.getMe(token).then(({ user }) => {
          if (!current()) return;
          if (roles.some(role => role === user.role)) setter({ token, user });
          else localStorage.removeItem(storageKey);
        }).catch((error) => {
          // A connection failure is not a rejection. Leave the slot closed until revalidated.
          if (current() && !(error instanceof TypeError)) localStorage.removeItem(storageKey);
        }).finally(() => {
          if (active && slot === 'customer' && (!loadStored(storageKey) || current())) setCheckingCustomer(false);
        });
      }
    }
    const onStorage = (event: StorageEvent) => refresh(event.key);
    refresh();
    window.addEventListener('storage', onStorage);
    return () => {
      active = false;
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const persistSlot = useCallback(
    (slot: 'customer' | 'pos' | 'driver', session: RoleSession | null) => {
      if (session) {
        localStorage.setItem(STORAGE_KEYS[slot], JSON.stringify({ token: session.token }));
      } else {
        localStorage.removeItem(STORAGE_KEYS[slot]);
      }
      if (slot === 'customer') {
        setCheckingCustomer(false);
        setCustomerSession(session);
      }
      if (slot === 'pos') setPosSession(session);
      if (slot === 'driver') setDriverSession(session);
    },
    []
  );

  const loginRole = useCallback(
    async (
      slot: 'customer' | 'pos' | 'driver',
      identifier: string,
      password: string,
      expectedRole?: UserRole, signal?: AbortSignal
    ) => {
      const role = expectedRole ?? ({ customer: 'CUSTOMER', pos: 'POS_CASHIER', driver: 'DRIVER' } as const)[slot];
      const res = await api.login({ identifier, password, expectedRole: role });
      checkCancellation(res, signal);
      persistSlot(slot, res);
      return res.user;
    },
    [persistSlot]
  );

  const registerCustomer = useCallback(
    async (payload: {
      name: string;
      email: string;
      phone: string;
      password: string;
      storeId?: string;
      address?: string;
    }, signal?: AbortSignal) => {
      const res = await api.registerCustomer(payload);
      checkCancellation(res, signal);
      persistSlot('customer', res);
      return res.user;
    },
    [persistSlot]
  );

  const logoutRole = useCallback(
    async (slot: 'customer' | 'pos' | 'driver') => {
      const current =
        slot === 'customer' ? customerSession : slot === 'pos' ? posSession : driverSession;
      persistSlot(slot, null);
      if (current) await api.logout(current.token).catch(() => {});
    },
    [customerSession, posSession, driverSession, persistSlot]
  );

  return (
    <AuthContext.Provider
      value={{
        checkingCustomer,
        customerSession,
        posSession,
        driverSession,
        loginRole,
        registerCustomer,
        logoutRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

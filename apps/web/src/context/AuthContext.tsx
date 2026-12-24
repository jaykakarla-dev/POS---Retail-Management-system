import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AuthUser, UserRole } from '@aurelia/shared';
import { api } from '../lib/api';

interface RoleSession {
  token: string;
  user: AuthUser;
}

interface AuthContextValue {
  customerSession: RoleSession | null;
  posSession: RoleSession | null;
  driverSession: RoleSession | null;
  loginRole: (
    slot: 'customer' | 'pos' | 'driver',
    identifier: string,
    password: string,
    expectedRole?: UserRole
  ) => Promise<AuthUser>;
  registerCustomer: (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    storeId?: string;
    address?: string;
  }) => Promise<AuthUser>;
  logoutRole: (slot: 'customer' | 'pos' | 'driver') => Promise<void>;
}

const STORAGE_KEYS = {
  customer: 'aurelia_auth_customer',
  pos: 'aurelia_auth_pos',
  driver: 'aurelia_auth_driver',
} as const;

function loadStored(key: string): RoleSession | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as RoleSession;
  } catch {
    return null;
  }
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Never grant a role from a cached user object. Verify the token and role first.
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
        if (!token) continue;
        const current = () => active && loadStored(storageKey)?.token === token;
        api.getMe(token).then(({ user }) => {
          if (!current()) return;
          if (roles.some(role => role === user.role)) setter({ token, user });
          else localStorage.removeItem(storageKey);
        }).catch(() => {
          if (current()) localStorage.removeItem(storageKey);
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
        localStorage.setItem(STORAGE_KEYS[slot], JSON.stringify(session));
      } else {
        localStorage.removeItem(STORAGE_KEYS[slot]);
      }
      if (slot === 'customer') setCustomerSession(session);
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
      expectedRole?: UserRole
    ) => {
      const res = await api.login({ identifier, password, expectedRole });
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
    }) => {
      const res = await api.registerCustomer(payload);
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

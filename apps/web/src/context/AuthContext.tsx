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
  const [customerSession, setCustomerSession] = useState<RoleSession | null>(() =>
    loadStored(STORAGE_KEYS.customer)
  );
  const [posSession, setPosSession] = useState<RoleSession | null>(() =>
    loadStored(STORAGE_KEYS.pos)
  );
  const [driverSession, setDriverSession] = useState<RoleSession | null>(() =>
    loadStored(STORAGE_KEYS.driver)
  );

  // Verify stored tokens against backend on boot so stale sessions auto-clear cleanly
  useEffect(() => {
    (
      [
        ['customer', customerSession, setCustomerSession],
        ['pos', posSession, setPosSession],
        ['driver', driverSession, setDriverSession],
      ] as const
    ).forEach(([slot, sess, setter]) => {
      if (!sess) return;
      api.getMe(sess.token).then(
        ({ user }) => {
          const updated = { token: sess.token, user };
          setter(updated);
          localStorage.setItem(STORAGE_KEYS[slot], JSON.stringify(updated));
        },
        () => {
          setter(null);
          localStorage.removeItem(STORAGE_KEYS[slot]);
        }
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      if (current) {
        await api.logout(current.token).catch(() => {});
      }
      persistSlot(slot, null);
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

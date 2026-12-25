import { CircleUserRound } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Product } from '@aurelia/shared';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { storeCart } from '../lib/useStoreCart';

export function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

export function ProfileEntry({ onClick, current }: { onClick: () => void; current: boolean }) {
  const { customerSession, checkingCustomer } = useAuth();
  const name = customerSession?.user.name;
  return (
    <button className="profile-entry" aria-current={current ? 'page' : undefined} aria-label={name ? 'Profile, ' + name : 'Profile'}
      onClick={onClick} disabled={checkingCustomer}>
      {name ? <b aria-hidden="true">{initials(name)}</b> : <CircleUserRound size={21} />}
      <span>Profile</span>
    </button>
  );
}

export function useOpenProfile() {
  const navigate = useNavigate();
  const location = useLocation();
  const { products, activeStore } = useStore();
  return (accountId?: string, pending?: { product: Product; qty: number } | null) => {
    // Commit the requested item under the verified account before the shop unmounts.
    if (accountId && pending && activeStore) {
      const product = products.find(item => item.id === pending.product.id && item.storeId === activeStore.id);
      if (product && product.stockQty > 0) {
        storeCart(activeStore.id, accountId, products).setCart(entries =>
          entries.some(entry => entry.product.id === product.id)
            ? entries.map(entry => entry.product.id === product.id ? { product, qty: entry.qty + pending.qty } : entry)
            : [...entries, { product, qty: pending.qty }]);
      }
    }
    navigate('/profile', { state: { fromShop: true, customerApp: location.pathname === '/customer-app' } });
  };
}

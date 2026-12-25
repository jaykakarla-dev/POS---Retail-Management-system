import { House, LayoutGrid, ListFilter, Menu } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ProfileEntry } from './ProfileEntry';

interface Props {
  active: 'Home' | 'Categories' | 'Menu' | 'Products' | 'Profile' | null;
  onProfile: () => void;
  onPage?: (products: boolean) => void;
  onCategories?: () => void;
  onMenu?: () => void;
}

export function ShoppingDock({ active, onProfile, onPage, onCategories, onMenu }: Props) {
  const navigate = useNavigate();
  const page = onPage ?? ((products: boolean) => navigate(products ? '/?view=products' : '/'));
  const open = (hash: string) => navigate('/#' + hash, { state: { mobileMenu: true } });
  return (
    <nav className="shop-dock no-print" aria-label="Shopping navigation">
      <button aria-label="Home" aria-current={active === 'Home' ? 'page' : undefined} onClick={() => page(false)}><House/></button>
      <button aria-label="Categories" data-catalog-toggle="true" aria-expanded={active === 'Categories'}
        onClick={onCategories ?? (() => open('categories'))}><LayoutGrid/></button>
      <button aria-label="Menu" aria-expanded={active === 'Menu'} aria-haspopup="dialog"
        onClick={onMenu ?? (() => open('menu'))}><Menu/></button>
      <button aria-label="Products" aria-current={active === 'Products' ? 'page' : undefined} onClick={() => page(true)}><ListFilter/></button>
      <ProfileEntry current={active === 'Profile'} onClick={onProfile} />
    </nav>
  );
}

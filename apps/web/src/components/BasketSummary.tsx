import { calculateLineItem, round2, type Product } from '@aurelia/shared';
import { ChevronRight, X } from 'lucide-react';
import { formatMoney } from './print/ThermalReceipt';
import './basket-summary.css';

interface BasketSummaryProps {
  cart: Array<{ product: Product; qty: number }>;
  currency: string;
  onOpen: () => void;
  onClear: () => void;
  customerApp?: boolean;
}

export function BasketSummary({ cart, currency, onOpen, onClear, customerApp = false }: BasketSummaryProps) {
  const entries = cart.filter(({ qty }) => qty > 0);
  if (!entries.length) return null;

  let subtotal = 0;
  let quantity = 0;
  for (const { product, qty } of entries) {
    const { lineTotal } = calculateLineItem({
      unitPrice: product.price,
      mrp: product.mrp,
      taxRate: product.taxRate,
      qty,
    });
    subtotal = round2(subtotal + lineTotal);
    quantity += qty;
  }

  const recent = entries.slice(-3).reverse();
  const count = quantity === 1 ? '1 item' : `${quantity} items`;
  const amount = formatMoney(subtotal, currency);
  const names = recent.map(({ product }) => product.name).join(', ');

  return (
    <div className={`basket-summary no-print${customerApp ? ' basket-summary-app' : ''}`}>
    <button type="button" className="basket-open"
      onClick={onOpen}
      aria-label={`View cart, ${count}, subtotal ${amount} before delivery`}
    >
      <span className="basket-photos" aria-hidden="true">
        {recent.map(({ product }) => (
          <img key={product.id} src={product.imageUrl} alt="" width="38" height="38" />
        ))}
      </span>
      <span className="basket-copy">
        <strong>View cart <span>· {count}</span></strong>
        <span className="basket-names">{names}</span>
      </span>
      <span className="basket-value" aria-live="polite" aria-atomic="true">
        <small>Subtotal</small>
        <b>{amount}</b>
      </span>
      <ChevronRight aria-hidden="true" size={19} />
    </button>
    <button type="button" className="basket-clear" aria-label="Clear cart" onClick={onClear}><X size={19}/></button>
    </div>
  );
}

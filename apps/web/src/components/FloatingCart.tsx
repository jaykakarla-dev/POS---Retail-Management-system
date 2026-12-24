import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ShoppingCart } from 'lucide-react';
import './floating-cart.css';

type CartProps = {
  count: number;
  onOpen: () => void;
  bottomOffset?: number;
};

type Point = { x: number; y: number };
type Drag = {
  id: number;
  start: Point;
  offset: Point;
  moved: boolean;
};

const clamp = (n: number) => Math.min(1, Math.max(0, n));

export function FloatingCart({ count, onOpen, bottomOffset }: CartProps) {
  const helpId = useId();
  const drag = useRef<Drag | null>(null);
  const skipClick = useRef(false);
  // Fractions of available travel keep the chosen height through viewport changes.
  const [dock, setDock] = useState<Point>({ x: 1, y: 1 });
  const [moving, setMoving] = useState<Point | null>(null);
  const position = moving ?? dock;

  function start(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    skipClick.current = false;
    const rect = e.currentTarget.getBoundingClientRect();
    drag.current = {
      id: e.pointerId,
      start: { x: e.clientX, y: e.clientY },
      offset: { x: e.clientX - rect.left, y: e.clientY - rect.top },
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function point(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.start.x, e.clientY - d.start.y) < 6) return;
    d.moved = true;
    skipClick.current = true;
    const button = e.currentTarget;
    const frame = button.parentElement!.getBoundingClientRect();
    return {
      x: clamp((e.clientX - d.offset.x - frame.left) / Math.max(1, frame.width - button.offsetWidth)),
      y: clamp((e.clientY - d.offset.y - frame.top) / Math.max(1, frame.height - button.offsetHeight)),
    };
  }

  function cancel(e: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    setMoving(null);
  }

  function moveByKey(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'Escape' && drag.current) {
      skipClick.current = true;
      drag.current = null;
      setMoving(null);
      return;
    }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    setDock(({ x, y }) => {
      switch (e.key) {
        case 'ArrowLeft': return { x: 0, y };
        case 'ArrowRight': return { x: 1, y };
        case 'Home': return { x, y: 0 };
        case 'End': return { x, y: 1 };
        default: return { x, y: clamp(y + (e.key === 'ArrowUp' ? -0.1 : 0.1)) };
      }
    });
  }

  if (count <= 0) return null;
  const amount = count + (count === 1 ? ' item' : ' items');
  return (
    <div
      className="cart-docking-area no-print"
      style={bottomOffset === undefined ? undefined : { bottom: 'calc(' + bottomOffset + 'px + env(safe-area-inset-bottom))' }}
    >
      <button
        type="button"
        className="floating-cart"
        aria-label={'Open cart (' + amount + ')'}
        aria-describedby={helpId}
        title="Open cart · Drag or use arrow keys to move"
        data-edge={dock.x === 0 ? 'left' : 'right'}
        data-moving={!!moving}
        style={{
          left: position.x * 100 + '%',
          top: position.y * 100 + '%',
          translate: -position.x * 100 + '% ' + -position.y * 100 + '%',
        }}
        onPointerDown={start}
        onPointerMove={e => {
          const next = point(e);
          if (next) setMoving(next);
        }}
        onPointerUp={e => {
          const next = point(e);
          const touchTap = !next && e.pointerType === 'touch' && drag.current?.id === e.pointerId;
          if (next) setDock({ x: next.x < 0.5 ? 0 : 1, y: next.y });
          cancel(e);
          // Mobile browsers may suppress the synthetic click after a drag.
          if (touchTap) {
            skipClick.current = true;
            onOpen();
          }
        }}
        onLostPointerCapture={cancel}
        onPointerCancel={cancel}
        onKeyDown={moveByKey}
        onClick={e => {
          if (!skipClick.current || e.detail === 0) onOpen();
          skipClick.current = false;
        }}
      >
        <ShoppingCart size={24} aria-hidden="true" />
        <span className="floating-cart-count" aria-hidden="true">{count}</span>
      </button>
      <span id={helpId} className="sr-only">Drag or use arrow keys to move the cart. Press Enter to open it.</span>
      <span role="status" className="sr-only">{amount} in cart</span>
    </div>
  );
}

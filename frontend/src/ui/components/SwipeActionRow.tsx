import { useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';

const SWIPE_THRESHOLD = 88;
const START_SLOP_PX = 8;

interface SwipeActionRowProps {
  children: React.ReactNode;
  isBusy?: boolean;
  onAction: () => void | boolean;
}

export function SwipeActionRow({ children, isBusy = false, onAction }: SwipeActionRowProps) {
  const [dragX, setDragX] = useState(0);
  const [armed, setArmed] = useState(false);
  const startRef = useRef<{
    id: number;
    x: number;
    y: number;
    axis: null | 'x' | 'y';
  } | null>(null);
  const dragXRef = useRef(0);
  const lastXRef = useRef(0);
  const suppressClickRef = useRef(false);

  const updateDrag = (next: number) => {
    dragXRef.current = next;
    setDragX(next);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (isBusy || armed) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, select, input, textarea')) return;
    suppressClickRef.current = false;
    startRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, axis: null };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = startRef.current;
    if (!start || start.id !== event.pointerId) return;

    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.axis) {
      if (Math.abs(dx) < START_SLOP_PX && Math.abs(dy) < START_SLOP_PX) return;
      start.axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
      if (start.axis === 'x') lastXRef.current = event.clientX;
    }
    if (start.axis !== 'x') return;

    suppressClickRef.current = true;
    event.preventDefault();
    const step = event.clientX - lastXRef.current;
    lastXRef.current = event.clientX;
    updateDrag(Math.max(-SWIPE_THRESHOLD, Math.min(0, dragXRef.current + step)));
  };

  const finish = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = startRef.current;
    if (!start || start.id !== event.pointerId) return;
    startRef.current = null;

    const finalDx = dragXRef.current;
    if (start.axis === 'x' && finalDx <= -SWIPE_THRESHOLD && !isBusy) {
      if (onAction() === false) {
        updateDrag(0);
        return;
      }
      setArmed(true);
      updateDrag(-260);
      window.setTimeout(() => {
        setArmed(false);
        updateDrag(0);
      }, 1200);
      return;
    }
    updateDrag(0);
  };

  const openRatio = Math.min(1, -dragX / SWIPE_THRESHOLD);

  return (
    <div
      className={`relative touch-pan-y select-none ${dragX < 0 || armed ? 'z-20' : ''}`}
      onClickCapture={(event) => {
        if (suppressClickRef.current) {
          event.preventDefault();
          event.stopPropagation();
          suppressClickRef.current = false;
        }
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
    >
      <div
        aria-hidden
        className={`absolute inset-y-0 right-0 w-full rounded-[10px] overflow-hidden bg-clay text-white flex items-center justify-end ${armed ? 'transition-opacity duration-[120ms]' : ''}`}
        style={{ opacity: armed ? 0 : openRatio }}
      >
        <span className="flex w-[88px] items-center justify-center">
          <Trash2 className="w-7 h-7" />
        </span>
      </div>
      <div
        className={`relative ${armed || !startRef.current ? 'transition-all duration-[160ms] ease-out' : ''}`}
        style={{
          transform: `translate3d(${dragX}px, 0, 0)`,
          opacity: armed ? 0 : 1,
        }}
      >
        {children}
      </div>
    </div>
  );
}

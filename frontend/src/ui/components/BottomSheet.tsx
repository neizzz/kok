import { useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  headerActions?: ReactNode;
  size?: 'default' | 'wide' | 'full';
  tone?: 'light' | 'dark';
  bodyClassName?: string;
  children: ReactNode;
}

const ANIMATION_MS = 200;

export function BottomSheet({
  open,
  onClose,
  title,
  headerActions,
  size = 'default',
  tone = 'light',
  bodyClassName,
  children,
}: BottomSheetProps) {
  const [mounted, setMounted] = useState(open);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      // 이중 rAF: 첫 프레임(초기 상태)이 반드시 페인트되도록 해 열릴 때도 transition이 재생되게 한다
      let innerRaf = 0;
      const outerRaf = requestAnimationFrame(() => {
        innerRaf = requestAnimationFrame(() => setEntered(true));
      });
      return () => {
        cancelAnimationFrame(outerRaf);
        cancelAnimationFrame(innerRaf);
      };
    }
    setEntered(false);
    const timer = window.setTimeout(() => setMounted(false), ANIMATION_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!mounted) return null;

  const sizeClass =
    size === 'full'
      ? 'w-full h-[94dvh] max-h-[94dvh]'
      : size === 'wide'
        ? 'w-full h-[92dvh] max-h-[92dvh]'
        : 'w-full max-h-[88dvh]';

  const surfaceClass =
    tone === 'dark'
      ? 'border-white/15 bg-[#16140f] text-paper'
      : 'border-line bg-white text-ink';

  const headerBorderClass = tone === 'dark' ? 'border-white/10' : 'border-line';
  const titleClass = tone === 'dark' ? 'text-paper' : 'text-ink';
  const closeBtnClass =
    tone === 'dark'
      ? 'text-paper/65 hover:bg-white/10 hover:text-paper'
      : 'text-muted hover:bg-soft hover:text-charcoal';

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center transition-opacity duration-200 ease-out ${
        entered ? 'opacity-100' : 'opacity-0'
      }`}
      role="dialog"
      aria-modal="true"
    >
      <button
        type="button"
        aria-label="닫기"
        onClick={onClose}
        className="absolute inset-0 bg-charcoal/65 backdrop-blur-xs"
      />
      <div
        className={`relative ${sizeClass} flex flex-col rounded-t-[16px] border border-b-0 ${surfaceClass} shadow-2xl transition-transform duration-200 ease-out pb-[env(safe-area-inset-bottom)] ${
          entered ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <div
          className={`shrink-0 px-4 sm:px-5 py-3.5 border-b ${headerBorderClass} flex items-center justify-between gap-3`}
        >
          <div className={`text-base font-bold min-w-0 truncate ${titleClass}`}>{title}</div>
          <div className="shrink-0 flex items-center gap-2">
            {headerActions}
            <button
              type="button"
              onClick={onClose}
              className={`shrink-0 p-1.5 rounded-lg transition-colors ${closeBtnClass}`}
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className={bodyClassName ?? 'px-5 py-4 overflow-y-auto flex-1 min-h-0'}>
          {children}
        </div>
      </div>
    </div>
  );
}

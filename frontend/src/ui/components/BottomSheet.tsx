import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import {
  isTopSheet,
  nextSheetHistoryId,
  readSheetStack,
  stateWithClosedSheet,
  stateWithOpenedSheet,
} from './sheetHistory.ts';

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

const ANIMATION_MS = 220;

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

  const navigate = useNavigate();
  const location = useLocation();
  const locationRef = useRef(location);
  locationRef.current = location;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  /** 이 시트가 점유 중인 히스토리 1 step 의 식별자. */
  const historyIdRef = useRef<number | null>(null);
  /**
   * 내 push 가 location 에 반영된 적 있으면 true.
   * push 직후 커밋에서는 location 이 아직 이전 값이므로, 이 플래그 없이 판정하면
   * pop 이 아닌데도 "식별자가 사라진다"고 오판해 시트가 즉시 닫힌다.
   */
  const sawOwnHistoryRef = useRef(false);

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

  /** 이 시트가 점유하던 히스토리 step 을 반납한다 (뒤로가기 1 회 = 시트 1 개 닫기 유지). */
  const releaseHistorySlot = useCallback(() => {
    const sheetId = historyIdRef.current;
    if (sheetId === null) return;
    historyIdRef.current = null;
    sawOwnHistoryRef.current = false;

    const current = locationRef.current;
    if (isTopSheet(current.state, sheetId)) {
      navigate(-1);
      return;
    }
    // 위에 다른 시트가 남아 있으면, 그 depth 를 건드리지 않고 내 항목만 빼낸다
    navigate(
      { pathname: current.pathname, search: current.search, hash: current.hash },
      { state: stateWithClosedSheet(current.state, sheetId), replace: true },
    );
  }, [navigate]);

  // 열릴 때 히스토리 1 step 확보 / 부모가 직접 닫았을 때(open=false) 반납
  useEffect(() => {
    if (!open) {
      releaseHistorySlot();
      return;
    }
    if (historyIdRef.current !== null) return;
    const sheetId = nextSheetHistoryId();
    historyIdRef.current = sheetId;
    sawOwnHistoryRef.current = false;
    const current = locationRef.current;
    navigate(
      { pathname: current.pathname, search: current.search, hash: current.hash },
      { state: stateWithOpenedSheet(current.state, sheetId) },
    );
  }, [open, navigate, releaseHistorySlot]);

  // 내 식별자가 location 에 실렸다고 확인된 뒤 사라졌다면 = 뒤로가기가 눌린 것
  useEffect(() => {
    const sheetId = historyIdRef.current;
    if (!open || sheetId === null) return;
    if (readSheetStack(location.state).includes(sheetId)) {
      sawOwnHistoryRef.current = true;
      return;
    }
    if (!sawOwnHistoryRef.current) return;
    historyIdRef.current = null;
    sawOwnHistoryRef.current = false;
    onCloseRef.current();
  }, [open, location.state]);

  /** 닫히는 모든 경로의 단일 진입점: 히스토리 반납 → 부모 상태 닫기. */
  const requestClose = useCallback(() => {
    releaseHistorySlot();
    onCloseRef.current();
  }, [releaseHistorySlot]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, requestClose]);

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
      : 'border-line bg-charcoal text-paper';

  const headerBorderClass = tone === 'dark' ? 'border-white/10' : 'border-line';
  const titleClass = tone === 'dark' ? 'text-paper' : 'text-paper';
  const closeBtnClass =
    tone === 'dark'
      ? 'text-paper/65 hover:bg-white/10 hover:text-paper'
      : 'text-muted hover:bg-soft hover:text-paper';

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center transition-opacity duration-[220ms] ease-out motion-reduce:transition-none ${
        entered ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
      role="dialog"
      aria-modal="true"
    >
      <button
        type="button"
        aria-label="닫기"
        onClick={requestClose}
        className="absolute inset-0 bg-charcoal/65 backdrop-blur-xs"
      />
      <div
        className={`relative ${sizeClass} flex flex-col rounded-t-[16px] border border-b-0 ${surfaceClass} shadow-2xl transition-transform duration-[220ms] ease-out motion-reduce:transition-none pb-[env(safe-area-inset-bottom)] ${
          entered ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <div
          className={`shrink-0 px-4 sm:px-5 py-3.5 border-b ${headerBorderClass} flex items-center justify-between gap-3`}
        >
          <div className={`text-base font-bold min-w-0 truncate ${titleClass}`}>{title}</div>
          <div className="shrink-0 flex items-center gap-1.5">
            {headerActions}
            <button
              type="button"
              onClick={requestClose}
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

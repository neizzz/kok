import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { NotificationItem } from '../../domain/entities/notification.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';

// fade in/out 속도: index.css 의 toast-in/toast-out 과 동일하게 맞춘다.
const EXIT_MS = 130;

const VARIANT_ICON = {
  error: XCircle,
  success: CheckCircle2,
  info: Info,
} as const;

interface ToastEntry {
  item: NotificationItem;
  leaving: boolean;
}

export function ToastViewport() {
  const { notifier } = useAppServices();
  const [entries, setEntries] = useState<ToastEntry[]>([]);
  const entriesRef = useRef<ToastEntry[]>([]);
  entriesRef.current = entries;

  useEffect(
    () =>
      notifier.subscribe((toasts) => {
        const incoming = new Set(toasts.map((item) => item.id));
        setEntries((prev) => {
          const next: ToastEntry[] = prev
            .filter((e) => incoming.has(e.item.id) || !e.leaving)
            .map((e) => (incoming.has(e.item.id) ? { ...e, leaving: false } : { ...e, leaving: true }));
          for (const item of toasts) {
            if (!next.some((e) => e.item.id === item.id)) {
              next.push({ item, leaving: false });
            }
          }
          for (const e of next) {
            if (e.leaving) {
              setTimeout(() => {
                setEntries((cur) => cur.filter((x) => !(x.item.id === e.item.id && x.leaving)));
              }, EXIT_MS);
            }
          }
          return next;
        });
      }),
    [notifier],
  );

  if (entries.length === 0) return null;

  // 하단 메뉴 바로 위에 여백을 두고 뜬다. 임시 알림이라 액션 바 위(z-50)에 겹쳐도 즉시 사라진다.
  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="fixed z-50 inset-x-0 bottom-[calc(var(--bottom-nav-h)+0.5rem+env(safe-area-inset-bottom))] flex flex-col items-center gap-2 px-4 pointer-events-none"
    >
      {entries.map(({ item, leaving }) => {
        const Icon = VARIANT_ICON[item.variant];
        return (
          <div
            key={item.id}
            role={item.variant === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto max-w-md w-full flex items-center gap-2 rounded-full bg-soft/95 backdrop-blur border border-white/15 text-white shadow-lg px-4 py-2.5 ${
              leaving ? 'toast-out' : 'toast-in'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0 text-white/80" />
            <p className="min-w-0 flex-1 text-xs leading-relaxed break-words">{item.message}</p>
            <button
              type="button"
              onClick={() => notifier.dismiss(item.id)}
              aria-label="알림 닫기"
              className="shrink-0 -mr-1 p-1 rounded-full text-white/60 hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

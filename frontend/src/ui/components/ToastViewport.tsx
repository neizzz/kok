import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { NotificationItem } from '../../domain/entities/notification.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';

const VARIANT_STYLES = {
  error: {
    container: 'bg-rose-50/95 border-rose-200 text-rose-950',
    icon: AlertCircle,
    iconColor: 'text-rose-600',
    badge: 'bg-rose-100 text-rose-700 border-rose-200',
  },
  success: {
    container: 'bg-emerald-50/95 border-emerald-200 text-emerald-950',
    icon: CheckCircle2,
    iconColor: 'text-emerald-600',
    badge: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  },
  info: {
    container: 'bg-indigo-50/95 border-indigo-200 text-indigo-950',
    icon: Info,
    iconColor: 'text-indigo-600',
    badge: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  },
} as const;

export function ToastViewport() {
  const { notifier } = useAppServices();
  const [toasts, setToasts] = useState<NotificationItem[]>([]);

  useEffect(() => notifier.subscribe(setToasts), [notifier]);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="fixed z-50 top-[calc(3.5rem+env(safe-area-inset-top))] inset-x-3 md:top-[calc(1rem+env(safe-area-inset-top))] md:left-auto md:right-4 md:w-full md:max-w-sm space-y-2 pointer-events-none"
    >
      {toasts.map((item) => {
        const style = VARIANT_STYLES[item.variant];
        const Icon = style.icon;
        return (
          <div
            key={item.id}
            role={item.variant === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 shadow-lg backdrop-blur-sm transition-all ${style.container}`}
          >
            <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${style.iconColor}`} />
            <div className="min-w-0 flex-1 space-y-0.5">
              {(item.title || item.badge) && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {item.title && <span className="text-xs font-bold">{item.title}</span>}
                  {item.badge && (
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold ${style.badge}`}
                    >
                      {item.badge}
                    </span>
                  )}
                </div>
              )}
              <p className="text-xs leading-relaxed break-words">{item.message}</p>
            </div>
            <button
              type="button"
              onClick={() => notifier.dismiss(item.id)}
              aria-label="알림 닫기"
              className="shrink-0 p-1 -mr-1 -mt-0.5 rounded-md opacity-60 hover:opacity-100 transition-opacity"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

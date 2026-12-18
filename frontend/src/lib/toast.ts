export type ToastVariant = 'error' | 'success' | 'info';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title?: string;
  message: string;
  badge?: string;
  createdAt: number;
}

type Listener = (toasts: ToastItem[]) => void;

const MAX_TOASTS = 4;
const DEFAULT_DURATION_MS = 5000;

let items: ToastItem[] = [];
const listeners = new Set<Listener>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function emit() {
  const snapshot = [...items];
  for (const listener of listeners) {
    listener(snapshot);
  }
}

export function subscribeToasts(listener: Listener): () => void {
  listeners.add(listener);
  listener([...items]);
  return () => {
    listeners.delete(listener);
  };
}

export function dismissToast(id: string): void {
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }
  const next = items.filter((item) => item.id !== id);
  if (next.length !== items.length) {
    items = next;
    emit();
  }
}

interface ShowToastOptions {
  title?: string;
  badge?: string;
  durationMs?: number;
}

function showToast(variant: ToastVariant, message: string, options: ShowToastOptions = {}): string {
  const normalizedMessage = message.trim() || '알 수 없는 오류가 발생했습니다.';
  const durationMs = options.durationMs ?? DEFAULT_DURATION_MS;

  // Deduplicate identical active toast (e.g., from background polling)
  const existing = items.find(
    (item) =>
      item.variant === variant &&
      item.message === normalizedMessage &&
      item.badge === options.badge
  );

  if (existing) {
    const prevTimer = timers.get(existing.id);
    if (prevTimer) clearTimeout(prevTimer);
    timers.set(
      existing.id,
      setTimeout(() => dismissToast(existing.id), durationMs)
    );
    return existing.id;
  }

  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const nextItem: ToastItem = {
    id,
    variant,
    title: options.title,
    message: normalizedMessage,
    badge: options.badge,
    createdAt: Date.now(),
  };

  items = [nextItem, ...items].slice(0, MAX_TOASTS);
  emit();

  if (durationMs > 0) {
    timers.set(
      id,
      setTimeout(() => dismissToast(id), durationMs)
    );
  }

  return id;
}

export const toast = {
  error: (message: string, options?: ShowToastOptions) =>
    showToast('error', message, { title: '요청 실패', ...options }),
  success: (message: string, options?: ShowToastOptions) =>
    showToast('success', message, { durationMs: 3500, ...options }),
  info: (message: string, options?: ShowToastOptions) =>
    showToast('info', message, { durationMs: 3500, ...options }),
  dismiss: dismissToast,
};

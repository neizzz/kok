import type { NotificationListener, NotifierPort } from '../../application/ports/notifier.ts';
import type { Clock } from '../../application/ports/system.ts';
import type {
  NotificationItem,
  NotificationVariant,
  NotifyOptions,
} from '../../domain/entities/notification.ts';

const MAX_TOASTS = 4;
const DEFAULT_DURATION_MS = 5000;

export class ToastStore implements NotifierPort {
  private readonly clock: Clock;
  private items: NotificationItem[] = [];
  private readonly listeners = new Set<NotificationListener>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(clock: Clock) {
    this.clock = clock;
  }

  subscribe(listener: NotificationListener): () => void {
    this.listeners.add(listener);
    listener([...this.items]);
    return () => {
      this.listeners.delete(listener);
    };
  }

  clear(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
    if (this.items.length > 0) {
      this.items = [];
      this.emit();
    }
  }

  dismiss(id: string): void {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    const next = this.items.filter((item) => item.id !== id);
    if (next.length !== this.items.length) {
      this.items = next;
      this.emit();
    }
  }

  error(message: string, options?: NotifyOptions): string {
    return this.show('error', message, { title: '요청 실패', ...options });
  }

  success(message: string, options?: NotifyOptions): string {
    return this.show('success', message, { durationMs: 3500, ...options });
  }

  info(message: string, options?: NotifyOptions): string {
    return this.show('info', message, { durationMs: 3500, ...options });
  }

  private show(
    variant: NotificationVariant,
    message: string,
    options: NotifyOptions = {},
  ): string {
    const normalizedMessage = message.trim() || '알 수 없는 오류가 발생했습니다.';
    const durationMs = options.durationMs ?? DEFAULT_DURATION_MS;

    const existing = this.items.find(
      (item) =>
        item.variant === variant &&
        item.message === normalizedMessage &&
        item.badge === options.badge,
    );

    if (existing) {
      const prevTimer = this.timers.get(existing.id);
      if (prevTimer) clearTimeout(prevTimer);
      if (durationMs > 0) {
        this.timers.set(
          existing.id,
          setTimeout(() => this.dismiss(existing.id), durationMs),
        );
      }
      return existing.id;
    }

    const nowMs = this.clock.now().getTime();
    const id = `${nowMs}-${Math.random().toString(36).slice(2, 8)}`;
    const nextItem: NotificationItem = {
      id,
      variant,
      title: options.title,
      message: normalizedMessage,
      badge: options.badge,
      createdAt: nowMs,
    };

    this.items = [nextItem, ...this.items].slice(0, MAX_TOASTS);
    this.emit();

    if (durationMs > 0) {
      this.timers.set(
        id,
        setTimeout(() => this.dismiss(id), durationMs),
      );
    }

    return id;
  }

  private emit(): void {
    const snapshot = [...this.items];
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}

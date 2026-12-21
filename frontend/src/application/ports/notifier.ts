import type { NotificationItem, NotifyOptions } from '../../domain/entities/notification.ts';

export type NotificationListener = (items: NotificationItem[]) => void;

export interface NotifierPort {
  error(message: string, options?: NotifyOptions): string;
  success(message: string, options?: NotifyOptions): string;
  info(message: string, options?: NotifyOptions): string;
  dismiss(id: string): void;
  subscribe(listener: NotificationListener): () => void;
}

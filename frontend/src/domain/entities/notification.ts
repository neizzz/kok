export type NotificationVariant = 'error' | 'success' | 'info';

export interface NotificationItem {
  id: string;
  variant: NotificationVariant;
  title?: string;
  message: string;
  badge?: string;
  createdAt: number;
}

export interface NotifyOptions {
  title?: string;
  badge?: string;
  durationMs?: number;
}

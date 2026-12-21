import { AppError } from '../../domain/errors.ts';
import type { NotifierPort } from '../ports/notifier.ts';

export function notifyApplicationError(error: unknown, notifier: NotifierPort): void {
  if (error instanceof AppError) {
    notifier.error(error.message, {
      title: error.isNetworkError ? '네트워크 오류' : 'API 요청 실패',
      badge: error.status > 0 ? `HTTP ${error.status}` : undefined,
    });
    return;
  }

  const message = error instanceof Error ? error.message : '요청 처리 중 오류가 발생했습니다.';
  notifier.error(message, { title: 'API 요청 실패' });
}

export function shouldRetryQueryError(failureCount: number, error: unknown): boolean {
  if (error instanceof AppError && error.isClientError) {
    return false;
  }
  return failureCount < 1;
}

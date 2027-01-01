import { isJobStatus, type JobStatus } from '../../domain/entities/job.ts';

/**
 * 저장함 상태 필터.
 *
 * URL 이 필터의 단일 진실이다(하단 메뉴의 필터 메뉴와 저장함 화면이 같은 값을 읽는다).
 * - 기본(저장됨) : 파라미터 없음
 * - 전체         : ?view=all
 * - 그 외 상태   : ?view=all&status=<status>
 *
 * 인박스·스와이프 액션이 심는 `?view=all&status=…` 딥링크와 동일한 스키마를 유지한다.
 */
export type SavedFilterKey = 'all' | JobStatus;

export const SAVED_FILTER_OPTIONS: ReadonlyArray<{ key: SavedFilterKey; label: string }> = [
  { key: 'completed', label: '저장됨' },
  { key: 'all', label: '전체' },
  { key: 'queued', label: '새벽 예약' },
  { key: 'waiting_review', label: '검토 대기' },
  { key: 'running', label: '실행 중' },
  { key: 'discarded', label: '폐기됨' },
  { key: 'failed', label: '실패' },
];

/** 저장함으로 들어오면 항상 이 필터로 시작한다. */
export const DEFAULT_SAVED_FILTER_KEY: SavedFilterKey = 'completed';

export function isSavedFilterKey(value: unknown): value is SavedFilterKey {
  return value === 'all' || isJobStatus(value);
}

export function savedFilterLabel(key: SavedFilterKey): string {
  return SAVED_FILTER_OPTIONS.find((opt) => opt.key === key)?.label ?? '저장됨';
}

/** 현재 URL 이 가리키는 필터. 파라미터가 없거나 깨진 값이면 기본값. */
export function savedFilterKeyFromSearchParams(searchParams: URLSearchParams): SavedFilterKey {
  if (searchParams.get('view') !== 'all') return DEFAULT_SAVED_FILTER_KEY;
  const status = searchParams.get('status');
  if (!status) return 'all';
  return isSavedFilterKey(status) ? status : 'all';
}

/** `base` 파라미터를 유지한 채 필터만 교체한다. 기본값이면 파라미터를 지운다. */
export function savedFilterSearchParams(
  base: URLSearchParams,
  key: SavedFilterKey,
): URLSearchParams {
  const next = new URLSearchParams(base);
  if (key === DEFAULT_SAVED_FILTER_KEY) {
    next.delete('view');
    next.delete('status');
    return next;
  }
  next.set('view', 'all');
  if (key === 'all') next.delete('status');
  else next.set('status', key);
  return next;
}

/** 목록 쿼리용 상태 값 (`''` = 전체). */
export function savedFilterQueryStatus(key: SavedFilterKey): '' | JobStatus {
  return key === 'all' ? '' : key;
}

/** 필터가 켜진 상태인지. 기본(저장됨)만 꺼진 상태로 본다. */
export function isSavedFilterActive(key: SavedFilterKey): boolean {
  return key !== DEFAULT_SAVED_FILTER_KEY;
}

/**
 * 하단 메뉴에 표시할 라벨. 항상 선택된 상태명을 그대로 쓴다(기본 저장됨 → '저장됨').
 * 선택은 사용자가 필터 메뉴에서 직접 바꿀 때까지 유지되며, 탭 동작으로는 바뀌지 않는다.
 */
export function savedFilterNavLabel(key: SavedFilterKey): string {
  return savedFilterLabel(key);
}

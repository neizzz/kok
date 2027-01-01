import type { JobStatus } from '../../domain/entities/job.ts';
import { readSheetStack } from './sheetHistory.ts';

/**
 * 피드 상세(`/jobs/:jobId`)의 '뒤로' 규칙.
 *
 * 상단 뒤로가기 버튼과, 저장/버리기 직후의 자동 뒤로가기가 같은 목적지를 쓴다.
 * 우선순위는 항상 ① 들어온 화면으로 히스토리 되돌아가기 → ② 아래 목록 경로다.
 */

/** 저장된 컨텐츠는 저장함, 검토 대기·진행 중·폐기됨은 내용을 보러 온 곳인 컨텐츠 피드로 돌아간다. */
export function jobDetailBackTo(status: JobStatus | undefined): string {
  return status === 'completed' ? '/saved' : '/';
}

export function jobDetailBackLabel(status: JobStatus | undefined): string {
  return status === 'completed' ? '저장함으로 돌아가기' : '컨텐츠 피드로 돌아가기';
}

/**
 * 히스토리 1 step 으로 이전 화면에 정말 돌아갈 수 있는지.
 * - 바로 열린 링크(라우터가 만든 첫 항목)면 되돌아갈 항목이 없다.
 * - 바텀시트가 히스토리 step 을 점유 중이면 뒤로가기는 '시트 닫기'에 쓰이므로 화면을 옮길 수 없다.
 */
export function canGoBackInHistory(location: { key: string; state: unknown }): boolean {
  if (location.key === 'default') return false;
  return readSheetStack(location.state).length === 0;
}

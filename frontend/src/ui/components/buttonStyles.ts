/**
 * 버튼 위계: 한 화면에서 솔리드(주 행동)는 1개만 사용하고 나머지는 secondary(아웃라인)로 둔다.
 * 외부 링크(n8n 에디터/실행 로그 등)는 항상 아웃라인.
 */
export const BUTTON_PRIMARY =
  'bg-ink hover:bg-brick text-paper border border-transparent';

export const BUTTON_SECONDARY =
  'bg-white hover:bg-gold-tint text-gold-deep border border-gold-line-strong';

/**
 * 바텀시트 ↔ 브라우저 히스토리 연동 헬퍼.
 *
 * 시트가 하나 열릴 때마다 라우터 location.state 에 식별자 하나를 push 한다.
 * → 뒤로가기(popstate) 로 가장 마지막 식별자가 사라지면, 그 시트가 닫혀야 한다는 뜻이다.
 * 여러 시트가 겹쳐 열려도 스택이 그대로 유지되므로 "열린 순서의 역순으로 1 step씩" 닫힌다.
 */

const SHEET_STACK_KEY = 'uiSheetStack';

let lastSheetId = 0;

/** 시트 한 개에 하나의 히스토리 depth 를 할당하는 고유 식별자. */
export function nextSheetHistoryId(): number {
  lastSheetId += 1;
  return lastSheetId;
}

/** location.state 에서 열려 있는 시트 스택(열린 순서)을 읽는다. */
export function readSheetStack(state: unknown): number[] {
  if (typeof state !== 'object' || state === null) return [];
  const raw = (state as Record<string, unknown>)[SHEET_STACK_KEY];
  if (!Array.isArray(raw)) return [];
  return raw.filter((id): id is number => typeof id === 'number');
}

function stripInternalKeys(state: unknown): Record<string, unknown> {
  if (typeof state !== 'object' || state === null) return {};
  const { [SHEET_STACK_KEY]: _ignored, ...rest } = state as Record<string, unknown>;
  return rest;
}

/** 시트 하나를 연 것과 같은 location.state 를 만든다. */
export function stateWithOpenedSheet(state: unknown, sheetId: number): Record<string, unknown> {
  const stack = readSheetStack(state);
  return { ...stripInternalKeys(state), [SHEET_STACK_KEY]: [...stack, sheetId] };
}

/** 특정 시트 하나만 닫힌 것과 같은 location.state 를 만든다(자식이 위에 있는 경우의 닫기). */
export function stateWithClosedSheet(state: unknown, sheetId: number): Record<string, unknown> {
  const stack = readSheetStack(state).filter((id) => id !== sheetId);
  const base = stripInternalKeys(state);
  if (stack.length === 0) return base;
  return { ...base, [SHEET_STACK_KEY]: stack };
}

/** 이 시트가 스택 최상단(= 맨 마지막에 열린 시트)인지. 최상단이면 뒤로가기가 곧 닫기다. */
export function isTopSheet(state: unknown, sheetId: number): boolean {
  const stack = readSheetStack(state);
  return stack.length > 0 && stack[stack.length - 1] === sheetId;
}

import { Bookmark, Home, Layers, Settings, type LucideIcon } from 'lucide-react';

export type NavTabKey = 'feed' | 'saved' | 'studio' | 'settings';

export interface NavTab {
  key: NavTabKey;
  to: string;
  label: string;
  icon: LucideIcon;
  matches: (pathname: string) => boolean;
}

const isSection =
  (base: string) =>
  (pathname: string): boolean =>
    pathname === base || pathname.startsWith(`${base}/`);

/** 저장함 섹션 여부. '저장함' 메뉴의 필터 메뉴가 유효한 범위만 true. */
export function isSavedSection(pathname: string): boolean {
  return isSection('/saved')(pathname);
}

export const NAV_TABS: NavTab[] = [
  { key: 'feed', to: '/', label: '피드', icon: Home, matches: isSection('/') },
  { key: 'saved', to: '/saved', label: '저장함', icon: Bookmark, matches: isSection('/saved') },
  { key: 'studio', to: '/studio', label: '스튜디오', icon: Layers, matches: isSection('/studio') },
  { key: 'settings', to: '/settings', label: '설정', icon: Settings, matches: isSection('/settings') },
];

const LAST_NAV_TAB_KEY = 'kok:lastNavTab';

/**
 * 하단 메뉴는 언제나 정확히 한 개가 선택된 상태다.
 * 메뉴와 직접 대응하지 않는 depth(/jobs/:id 등)에서는 마지막으로 머물렀던 섹션 선택을 유지한다.
 */
export function resolveActiveNavTab(pathname: string, lastTabKey: string | null): NavTabKey {
  const direct = NAV_TABS.find((tab) => tab.matches(pathname));
  if (direct) return direct.key;
  return NAV_TABS.some((tab) => tab.key === lastTabKey) ? (lastTabKey as NavTabKey) : 'feed';
}

export function readLastNavTab(): string | null {
  try {
    return window.sessionStorage.getItem(LAST_NAV_TAB_KEY);
  } catch {
    return null;
  }
}

export function rememberLastNavTab(pathname: string): void {
  const direct = NAV_TABS.find((tab) => tab.matches(pathname));
  if (!direct) return;
  try {
    window.sessionStorage.setItem(LAST_NAV_TAB_KEY, direct.key);
  } catch {
    /* 프라이빗 모드 등 저장 실패는 선택 유지 기능만 degraded 되게 둔다 */
  }
}

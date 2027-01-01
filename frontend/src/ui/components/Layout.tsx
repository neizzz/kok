import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { statusStatsCount, type JobStats } from '../../domain/entities/job.ts';
import {
  NAV_TABS,
  isSavedSection,
  readLastNavTab,
  rememberLastNavTab,
  resolveActiveNavTab,
  type NavTab,
} from './bottomNav.ts';
import {
  SAVED_FILTER_OPTIONS,
  isSavedFilterKey,
  savedFilterKeyFromSearchParams,
  savedFilterNavLabel,
  savedFilterQueryStatus,
  savedFilterSearchParams,
} from './savedStatusFilter.ts';
import { BottomNavFilterMenu, type BottomNavFilterEntry } from './BottomNavFilterMenu.tsx';
import { useAppServices } from '../app/AppServicesContext.tsx';

const APP_BG_COLOR = '#05060d';

/**
 * 피드 홈을 제외한 모든 화면의 상단 여백. 스튜디오 허브 기준값으로 통일한다.
 * (화면 안에서 각자 pt 를 더하지 않는다 → 화면마다 다른 여백이 생기지 않는다)
 */
const PAGE_TOP_PADDING_CLASS = 'pt-4.5';

export function Layout() {
  const { useCases } = useAppServices();
  const { pathname, search } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const isFeedHome = pathname === '/';

  // 하단 메뉴 선택은 항상 유지된다: 깊이가 깊어져도 마지막 섹션을 기억한다
  const activeTabKey = resolveActiveNavTab(pathname, readLastNavTab());

  /** 저장함 안에서만 '저장함' 메뉴가 상태 필터 메뉴를 담당한다. 저장함 밖이면 null. */
  const savedFilterKey = isSavedSection(pathname)
    ? savedFilterKeyFromSearchParams(searchParams)
    : null;
  const [savedFilterOpen, setSavedFilterOpen] = useState(false);

  useEffect(() => {
    rememberLastNavTab(pathname);
  }, [pathname]);

  // 화면을 옮기거나 필터를 고르면 필터 메뉴는 접는다
  useEffect(() => {
    setSavedFilterOpen(false);
  }, [pathname, search]);

  useEffect(() => {
    let themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!themeMeta) {
      themeMeta = document.createElement('meta');
      themeMeta.name = 'theme-color';
      document.head.appendChild(themeMeta);
    }
    themeMeta.setAttribute('content', APP_BG_COLOR);
    document.documentElement.style.backgroundColor = APP_BG_COLOR;
    document.body.style.backgroundColor = APP_BG_COLOR;

    return () => {
      themeMeta?.setAttribute('content', APP_BG_COLOR);
      document.documentElement.style.backgroundColor = APP_BG_COLOR;
      document.body.style.backgroundColor = APP_BG_COLOR;
    };
  }, []);

  const { data: stats } = useQuery({
    queryKey: ['job-stats'],
    queryFn: () => useCases.jobs.getStats(),
    refetchInterval: 5000,
  });

  const waitingCount = stats?.waiting_review ?? 0;

  const selectSavedFilter = (key: string) => {
    if (!isSavedFilterKey(key)) return;
    setSearchParams(savedFilterSearchParams(searchParams, key), { replace: true });
  };

  /**
   * '저장함' 탭은 필터를 직접 바꾸지 않고 메뉴를 열고 닫기만 한다.
   * 선택된 상태는 사용자가 메뉴에서 직접 고를 때까지 유지된다.
   */
  const activateSavedTab = () => {
    if (!savedFilterKey) return;
    setSavedFilterOpen((open) => !open);
  };

  const containerSurfaceClass = isFeedHome
    ? 'h-dvh overflow-hidden bg-[#05060d]'
    : 'min-h-dvh overflow-x-clip bg-[#05060d]';

  return (
    <div className={`flex flex-col ${containerSurfaceClass}`}>
      <main
        className={`flex-1 min-w-0 pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] ${
          isFeedHome ? 'min-h-0 overflow-hidden' : 'overflow-x-clip'
        }`}
      >
        <div
          className={
            isFeedHome
              ? 'h-full max-w-5xl mx-auto px-4 pt-2 pb-3 flex flex-col'
              : `max-w-5xl mx-auto px-4 ${PAGE_TOP_PADDING_CLASS} pb-[calc(var(--bottom-nav-h)+1.5rem+env(safe-area-inset-bottom))]`
          }
        >
          <Outlet />
        </div>
      </main>

      <nav
        aria-label="하단 메뉴"
        className={`${
          isFeedHome ? 'shrink-0' : 'fixed bottom-0 inset-x-0'
        } z-30 bg-ink/95 backdrop-blur border-t border-white/10 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]`}
      >
        <div className="max-w-lg mx-auto grid grid-cols-4">
          {NAV_TABS.map((tab) => (
            <BottomNavButton
              key={tab.key}
              tab={tab}
              active={tab.key === activeTabKey}
              pendingCount={tab.key === 'feed' ? waitingCount : 0}
              filterMenu={
                tab.key === 'saved' && savedFilterKey
                  ? {
                      open: savedFilterOpen,
                      label: savedFilterNavLabel(savedFilterKey),
                      entries: buildSavedFilterEntries(stats),
                      selectedKey: savedFilterKey,
                      onSelect: selectSavedFilter,
                      onClose: () => setSavedFilterOpen(false),
                      onActivate: activateSavedTab,
                    }
                  : undefined
              }
            />
          ))}
        </div>
      </nav>
    </div>
  );
}

/** 저장함 필터 메뉴 항목: 라벨과 서버 집계 건수를 함께 보여준다. */
function buildSavedFilterEntries(stats: JobStats | undefined): BottomNavFilterEntry[] {
  return SAVED_FILTER_OPTIONS.map((opt) => ({
    key: opt.key,
    label: opt.label,
    count: statusStatsCount(stats, savedFilterQueryStatus(opt.key)),
  }));
}

function bottomNavClass(active: boolean): string {
  // 높이는 --bottom-nav-h 토큰으로 고정한다: 콘텐츠 높이에서 나오면 액션 바/토스트가 그 위에 얹힐 자리를 계산할 수 없다.
  return `relative flex h-[var(--bottom-nav-h)] flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium tracking-wide transition-colors ${
    active ? 'text-gold' : 'text-paper/50 hover:text-paper/80'
  }`;
}

/** 하단 메뉴 하나에 묶인 필터 메뉴 상태. 탭은 메뉴를 열고 닫는 동작만 한다. */
interface BottomNavFilterMenuBinding {
  open: boolean;
  /** 선택된 상태 라벨 = 메뉴명에 쓰이는 값 */
  label: string;
  entries: BottomNavFilterEntry[];
  selectedKey: string;
  onSelect: (key: string) => void;
  onClose: () => void;
  onActivate: () => void;
}

interface BottomNavButtonProps {
  tab: NavTab;
  active: boolean;
  pendingCount: number;
  filterMenu?: BottomNavFilterMenuBinding;
}

function BottomNavButton({ tab, active, pendingCount, filterMenu }: BottomNavButtonProps) {
  const Icon = tab.icon;
  // 저장함 안에서는 메뉴명을 선택된 상태명으로 드러낸다 (저장함 → 폐기됨 등)
  const label = filterMenu?.label ?? tab.label;

  const ariaParts = [tab.label];
  if (filterMenu) ariaParts.push(`필터 ${filterMenu.label} · 메뉴 열기`);
  if (pendingCount > 0) ariaParts.push(`검토 대기 ${pendingCount}건`);

  return (
    <div className="relative">
      <Link
        to={tab.to}
        aria-current={active ? 'page' : undefined}
        aria-haspopup={filterMenu ? 'true' : undefined}
        aria-expanded={filterMenu ? filterMenu.open : undefined}
        aria-label={ariaParts.join(' · ')}
        title={pendingCount > 0 ? `검토 대기 ${pendingCount}건` : undefined}
        className={bottomNavClass(active)}
        onClick={(event) => {
          if (!filterMenu) return;
          // 이동하지 않고 필터 메뉴만 열고 닫는다. 필터 선택은 메뉴에서 직접 바꾼다.
          // 이미 열려 있으면 패널 밖 레이어가 클릭을 가로채 닫힌다.
          event.preventDefault();
          filterMenu.onActivate();
        }}
      >
        <span
          className={`relative inline-flex items-center justify-center w-14 h-8 rounded-full transition-colors ${
            active ? 'bg-gold/15 text-gold shadow-[0_0_12px_rgba(0,229,255,0.2)]' : ''
          }`}
        >
          <span className="relative">
            <Icon className="w-5 h-5" />
            {pendingCount > 0 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 flex items-center justify-center text-[10px] font-bold rounded-full bg-gold text-ink">
                {pendingCount > 99 ? '99+' : pendingCount}
              </span>
            )}
          </span>
        </span>
        <span className="max-w-full truncate">{label}</span>
      </Link>

      {filterMenu?.open && (
        <BottomNavFilterMenu
          label={`${tab.label} 상태 필터`}
          heading="상태"
          entries={filterMenu.entries}
          selectedKey={filterMenu.selectedKey}
          onSelect={filterMenu.onSelect}
          onClose={filterMenu.onClose}
        />
      )}
    </div>
  );
}

import { useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bookmark, Home, Layers, Settings } from 'lucide-react';
import { useAppServices } from '../app/AppServicesContext.tsx';

const APP_BG_COLOR = '#14120c';

export function Layout() {
  const { useCases } = useAppServices();
  const { pathname } = useLocation();

  const isFeedHome = pathname === '/';
  const isJobDetail = pathname.startsWith('/jobs/');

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

  const bottomNavClass = ({ isActive }: { isActive: boolean }) =>
    `relative flex flex-col items-center justify-center gap-0.5 py-2 px-1 text-[11px] font-medium tracking-wide transition-colors ${
      isActive
        ? 'text-gold'
        : 'text-paper/50 hover:text-paper/80'
    }`;

  const containerSurfaceClass = isFeedHome
    ? 'h-dvh overflow-hidden bg-[#14120c]'
    : 'min-h-dvh overflow-x-clip bg-[#14120c]';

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
              : `max-w-5xl mx-auto px-4 ${isJobDetail ? 'pt-3' : 'pt-1.5'} pb-[calc(5rem+env(safe-area-inset-bottom))]`
          }
        >
          <Outlet />
        </div>
      </main>

      <nav
        aria-label="하단 메뉴"
        className={`${
          isFeedHome ? 'shrink-0' : 'fixed bottom-0 inset-x-0'
        } z-30 bg-[#221c12] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]`}
      >
        <div className="max-w-lg mx-auto grid grid-cols-4">
          <NavLink
            to="/"
            end
            className={bottomNavClass}
            aria-label={waitingCount > 0 ? `피드 · 검토 대기 ${waitingCount}건` : '피드'}
            title={waitingCount > 0 ? `검토 대기 ${waitingCount}건` : undefined}
          >
            {({ isActive }) => (
              <>
                <span
                  className={`relative inline-flex items-center justify-center w-14 h-8 rounded-full transition-colors ${
                    isActive ? 'bg-white text-ink' : ''
                  }`}
                >
                  <span className="relative">
                    <Home className="w-5 h-5" />
                    {waitingCount > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 flex items-center justify-center text-[10px] font-bold rounded-full bg-gold text-ink">
                        {waitingCount > 99 ? '99+' : waitingCount}
                      </span>
                    )}
                  </span>
                </span>
                <span>피드</span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/saved"
            className={bottomNavClass}
            aria-label="저장함"
          >
            {({ isActive }) => (
              <>
                <span
                  className={`relative inline-flex items-center justify-center w-14 h-8 rounded-full transition-colors ${
                    isActive ? 'bg-white text-ink' : ''
                  }`}
                >
                  <Bookmark className="w-5 h-5" />
                </span>
                <span>저장함</span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/studio"
            className={bottomNavClass}
            aria-label="스튜디오"
          >
            {({ isActive }) => (
              <>
                <span
                  className={`relative inline-flex items-center justify-center w-14 h-8 rounded-full transition-colors ${
                    isActive ? 'bg-white text-ink' : ''
                  }`}
                >
                  <Layers className="w-5 h-5" />
                </span>
                <span>스튜디오</span>
              </>
            )}
          </NavLink>

          <NavLink to="/settings" className={bottomNavClass}>
            {({ isActive }) => (
              <>
                <span
                  className={`inline-flex items-center justify-center w-14 h-8 rounded-full transition-colors ${
                    isActive ? 'bg-white text-ink' : ''
                  }`}
                >
                  <Settings className="w-5 h-5" />
                </span>
                <span>설정</span>
              </>
            )}
          </NavLink>
        </div>
      </nav>
    </div>
  );
}

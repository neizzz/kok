import { Link, NavLink, Outlet } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bookmark, ExternalLink, Home, Settings, Sparkles } from 'lucide-react';
import { useAppServices } from '../app/AppServicesContext.tsx';

export function Layout() {
  const { useCases } = useAppServices();

  const { data: stats } = useQuery({
    queryKey: ['job-stats'],
    queryFn: () => useCases.jobs.getStats(),
    refetchInterval: 5000,
  });

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: () => useCases.settings.get(),
    staleTime: 30_000,
  });

  const waitingCount = stats?.waiting_review ?? 0;
  const savedCount = stats?.completed ?? 0;

  const bottomNavClass = ({ isActive }: { isActive: boolean }) =>
    `relative flex flex-col items-center justify-center gap-0.5 py-2 px-1 text-[11px] font-medium transition-colors ${
      isActive ? 'text-indigo-600' : 'text-slate-500 hover:text-slate-800'
    }`;

  return (
    <div className="min-h-dvh flex flex-col bg-slate-50">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        <div className="max-w-5xl mx-auto px-4 h-12 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-slate-900 flex items-center justify-center">
              <Sparkles className="w-3.5 h-3.5 text-white" />
            </div>
            <span className="font-bold text-sm tracking-tight text-slate-900">Kok Studio</span>
          </Link>

          <div className="flex items-center gap-2">
            {settings?.n8n_public_url && (
              <a
                href={useCases.settings.resolveExternalUrl(settings.n8n_public_url)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors"
              >
                <span>n8n</span>
                <ExternalLink className="w-3 h-3 text-slate-400" />
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 min-w-0 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        <div className="max-w-5xl mx-auto px-4 py-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))]">
          <Outlet />
        </div>
      </main>

      <nav
        aria-label="하단 메뉴"
        className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
      >
        <div className="max-w-md mx-auto grid grid-cols-3">
          <NavLink to="/" end className={bottomNavClass}>
            <span className="relative">
              <Home className="w-5 h-5" />
              {waitingCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 flex items-center justify-center text-[10px] font-bold rounded-full bg-amber-400 text-slate-900">
                  {waitingCount > 99 ? '99+' : waitingCount}
                </span>
              )}
            </span>
            <span>피드</span>
          </NavLink>

          <NavLink to="/saved" className={bottomNavClass}>
            <span className="relative">
              <Bookmark className="w-5 h-5" />
              {savedCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 flex items-center justify-center text-[10px] font-bold rounded-full bg-slate-900 text-white">
                  {savedCount > 99 ? '99+' : savedCount}
                </span>
              )}
            </span>
            <span>저장함</span>
          </NavLink>

          <NavLink to="/settings" className={bottomNavClass}>
            <Settings className="w-5 h-5" />
            <span>설정</span>
          </NavLink>
        </div>
      </nav>
    </div>
  );
}

import { Link, NavLink, Outlet } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarClock,
  ExternalLink,
  Inbox,
  Layers,
  Settings,
  Sparkles,
} from 'lucide-react';
import { api } from '../api/client';
import { resolveBrowserUrl } from '../lib/externalUrl';

export function Layout() {
  const { data: stats } = useQuery({
    queryKey: ['job-stats'],
    queryFn: api.getJobStats,
    refetchInterval: 5000,
  });

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: api.getSettings,
    staleTime: 30_000,
  });

  const { data: activeSchedules = [] } = useQuery({
    queryKey: ['schedules', 'active'],
    queryFn: () => api.listSchedules({ status: 'active' }),
    refetchInterval: 15_000,
  });

  const waitingCount = stats?.waiting_review ?? 0;

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-600 text-white shadow-sm'
        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
    }`;

  const mobileNavClass = ({ isActive }: { isActive: boolean }) =>
    `relative flex flex-col items-center justify-center gap-0.5 py-2 px-1 text-[11px] font-medium transition-colors ${
      isActive ? 'text-indigo-600' : 'text-slate-500 hover:text-slate-800'
    }`;

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-64 bg-slate-900 text-slate-100 flex-col shrink-0 border-r border-slate-800">
        <div className="px-5 py-5 border-b border-slate-800">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500 flex items-center justify-center shadow-sm">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="font-bold text-base tracking-tight text-white">Kok Studio</div>
              <div className="text-[11px] text-slate-400">n8n Content Automation</div>
            </div>
          </Link>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          <NavLink to="/" end className={navClass}>
            <span className="flex items-center gap-2.5">
              <Inbox className="w-4 h-4" />
              검토 대기함 & 작업
            </span>
            {waitingCount > 0 && (
              <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-amber-400 text-slate-900">
                {waitingCount}
              </span>
            )}
          </NavLink>

          <NavLink to="/blueprints" className={navClass}>
            <span className="flex items-center gap-2.5">
              <Layers className="w-4 h-4" />
              컨텐츠 워크플로
            </span>
          </NavLink>

          <NavLink to="/schedules" className={navClass}>
            <span className="flex items-center gap-2.5">
              <CalendarClock className="w-4 h-4" />
              예약 스케줄
            </span>
            {activeSchedules.length > 0 && (
              <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-indigo-400/20 text-indigo-200 border border-indigo-400/30">
                {activeSchedules.length}
              </span>
            )}
          </NavLink>

          <NavLink to="/settings" className={navClass}>
            <span className="flex items-center gap-2.5">
              <Settings className="w-4 h-4" />
              n8n 연동 설정
            </span>
          </NavLink>
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-2">
          {settings?.n8n_public_url && (
            <a
              href={resolveBrowserUrl(settings.n8n_public_url)}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 transition-colors"
            >
              <span>n8n 에디터 열기</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            </a>
          )}
          <div className="text-[11px] text-slate-500 px-1">
            Human-in-the-Loop Ready
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-30 bg-slate-900 text-white px-4 h-14 flex items-center justify-between border-b border-slate-800">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-indigo-500 flex items-center justify-center shadow-sm">
            <Sparkles className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="font-bold text-sm tracking-tight text-white">Kok Studio</span>
        </Link>
        {settings?.n8n_public_url && (
          <a
            href={resolveBrowserUrl(settings.n8n_public_url)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-200"
          >
            <span>n8n</span>
            <ExternalLink className="w-3 h-3 text-slate-400" />
          </a>
        )}
      </header>

      <main className="flex-1 min-w-0 overflow-y-auto">
        <div className="max-w-7xl mx-auto px-4 py-5 pb-24 md:px-6 md:py-7 md:pb-7">
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="모바일 내비게이션"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 grid grid-cols-4 pb-[env(safe-area-inset-bottom)]"
      >
        <NavLink to="/" end className={mobileNavClass}>
          <span className="relative">
            <Inbox className="w-5 h-5" />
            {waitingCount > 0 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 flex items-center justify-center text-[10px] font-bold rounded-full bg-amber-400 text-slate-900">
                {waitingCount}
              </span>
            )}
          </span>
          <span>대기함</span>
        </NavLink>

        <NavLink to="/blueprints" className={mobileNavClass}>
          <Layers className="w-5 h-5" />
          <span>워크플로</span>
        </NavLink>

        <NavLink to="/schedules" className={mobileNavClass}>
          <span className="relative">
            <CalendarClock className="w-5 h-5" />
            {activeSchedules.length > 0 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 flex items-center justify-center text-[10px] font-bold rounded-full bg-indigo-600 text-white">
                {activeSchedules.length}
              </span>
            )}
          </span>
          <span>예약</span>
        </NavLink>

        <NavLink to="/settings" className={mobileNavClass}>
          <Settings className="w-5 h-5" />
          <span>설정</span>
        </NavLink>
      </nav>
    </div>
  );
}

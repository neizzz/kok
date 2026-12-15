import { Link, NavLink, Outlet } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ExternalLink,
  Inbox,
  Layers,
  Settings,
  Sparkles,
} from 'lucide-react';
import { api } from '../api/client';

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

  const waitingCount = stats?.waiting_review ?? 0;

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-600 text-white shadow-sm'
        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
    }`;

  return (
    <div className="min-h-screen flex bg-slate-50">
      <aside className="w-64 bg-slate-900 text-slate-100 flex flex-col shrink-0 border-r border-slate-800">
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
              href={settings.n8n_public_url}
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

      <main className="flex-1 min-w-0 overflow-y-auto">
        <div className="max-w-7xl mx-auto px-6 py-7">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

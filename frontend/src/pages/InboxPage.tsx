import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  GitBranch,
  Layers,
  Play,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import { JobStatusBadge } from '../components/StatusBadge';
import type { JobStatus } from '../types/domain';

const FILTER_TABS: Array<{ key: '' | JobStatus; label: string }> = [
  { key: '', label: '전체' },
  { key: 'waiting_review', label: '검토 대기' },
  { key: 'running', label: '실행 중' },
  { key: 'completed', label: '완료' },
  { key: 'discarded', label: '폐기됨' },
  { key: 'failed', label: '실패' },
];

export function InboxPage() {
  const [statusFilter, setStatusFilter] = useState<'' | JobStatus>('');

  const { data: stats } = useQuery({
    queryKey: ['job-stats'],
    queryFn: api.getJobStats,
    refetchInterval: 5000,
  });

  const { data: waitingJobs = [] } = useQuery({
    queryKey: ['jobs', 'waiting_review'],
    queryFn: () => api.listJobs({ status: 'waiting_review' }),
    refetchInterval: 5000,
  });

  const { data: jobs = [], isLoading } = useQuery({
    queryKey: ['jobs', statusFilter || 'all'],
    queryFn: () => api.listJobs(statusFilter ? { status: statusFilter } : undefined),
    refetchInterval: 5000,
  });

  const statCards = [
    {
      label: '검토 대기',
      value: stats?.waiting_review ?? 0,
      icon: Clock,
      accent: 'text-amber-700 bg-amber-50 border-amber-200',
    },
    {
      label: '실행 중',
      value: stats?.running ?? 0,
      icon: Play,
      accent: 'text-sky-700 bg-sky-50 border-sky-200',
    },
    {
      label: '완료됨',
      value: stats?.completed ?? 0,
      icon: CheckCircle2,
      accent: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      label: '폐기됨',
      value: stats?.discarded ?? 0,
      icon: Trash2,
      accent: 'text-rose-700 bg-rose-50 border-rose-200',
    },
  ];

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">검토 대기함 & 작업 현황</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            n8n 워크플로에서 생성된 컨텐츠를 검토하여 승인·재생성·폐기하고 후속 작업을 이어갑니다.
          </p>
        </div>
        <Link
          to="/blueprints"
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-xs transition-colors"
        >
          <Layers className="w-4 h-4" />
          새 컨텐츠 생성 실행
        </Link>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex items-center justify-between"
            >
              <div>
                <div className="text-xs font-medium text-slate-500">{card.label}</div>
                <div className="text-2xl font-bold text-slate-900 mt-1">{card.value}</div>
              </div>
              <div className={`w-10 h-10 rounded-lg border flex items-center justify-center ${card.accent}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Priority Review Queue */}
      {waitingJobs.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            <h2 className="text-base font-bold text-slate-900">
              지금 검토가 필요한 작업 ({waitingJobs.length})
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {waitingJobs.map((job) => (
              <Link
                key={job.id}
                to={`/jobs/${job.id}`}
                className="group bg-white rounded-xl border-2 border-amber-200 hover:border-amber-400 p-4 shadow-xs transition-all flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-medium text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                      {job.blueprint_name}
                    </span>
                    <JobStatusBadge status={job.status} />
                  </div>
                  <div className="font-semibold text-slate-900 truncate">{job.title}</div>
                  <div className="text-xs text-slate-500 mt-1">
                    {new Date(job.updated_at).toLocaleString('ko-KR')}
                  </div>
                </div>
                <div className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-amber-700 group-hover:translate-x-0.5 transition-transform">
                  검토하기
                  <ArrowRight className="w-4 h-4" />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* All Jobs Table */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900">전체 작업 목록</h2>
          <div className="flex flex-wrap items-center gap-1">
            {FILTER_TABS.map((t) => (
              <button
                key={t.key || 'all'}
                type="button"
                onClick={() => setStatusFilter(t.key)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  statusFilter === t.key
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="p-10 text-center text-sm text-slate-500">작업 목록을 불러오는 중...</div>
        ) : jobs.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-medium text-slate-700">표시할 작업이 없습니다.</div>
            <p className="text-xs text-slate-500">
              먼저 &lsquo;n8n 연동 설정&rsquo;에서 스타터 워크플로를 임포트하거나 &lsquo;컨텐츠 워크플로&rsquo;에서 새 작업을 시작해보세요.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {jobs.map((job) => (
              <Link
                key={job.id}
                to={`/jobs/${job.id}`}
                className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 hover:bg-slate-50 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900 truncate">
                      {job.title}
                    </span>
                    {job.parent_job_id && (
                      <span className="shrink-0 inline-flex items-center gap-1 text-[11px] text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full">
                        <GitBranch className="w-3 h-3" />
                        후속 작업
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-1">
                    <span>{job.blueprint_name}</span>
                    <span>•</span>
                    <span>{new Date(job.created_at).toLocaleString('ko-KR')}</span>
                    {job.error_message && (
                      <span className="text-rose-600 truncate max-w-full sm:max-w-md">{job.error_message}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <JobStatusBadge status={job.status} />
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarClock,
  ExternalLink,
  Layers,
  Pause,
  Play,
  Repeat,
  Trash2,
} from 'lucide-react';
import type { ScheduleStatus } from '../../domain/entities/schedule.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';
import { ScheduleStatusBadge } from '../components/StatusBadge.tsx';

const STATUS_TABS: Array<{ key: '' | ScheduleStatus; label: string }> = [
  { key: '', label: '전체' },
  { key: 'active', label: '활성' },
  { key: 'paused', label: '일시정지' },
  { key: 'completed', label: '완료됨' },
];

export function SchedulesPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { useCases } = useAppServices();
  const [statusFilter, setStatusFilter] = useState<'' | ScheduleStatus>('');
  const [notice, setNotice] = useState<string | null>(null);

  const { data: schedules = [], isLoading } = useQuery({
    queryKey: ['schedules', statusFilter || 'all'],
    queryFn: () =>
      useCases.schedules.list(statusFilter ? { status: statusFilter } : undefined),
    refetchInterval: 10_000,
  });

  const pauseMut = useMutation({
    mutationFn: (id: string) => useCases.schedules.pause(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['schedules'] });
      setNotice('예약이 일시정지되었습니다.');
    },
    onError: (err: Error) => setNotice(`오류: ${err.message}`),
  });

  const resumeMut = useMutation({
    mutationFn: (id: string) => useCases.schedules.resume(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['schedules'] });
      setNotice('예약이 다시 활성화되었습니다.');
    },
    onError: (err: Error) => setNotice(`오류: ${err.message}`),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => useCases.schedules.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['schedules'] });
      setNotice('예약이 삭제되었습니다.');
    },
    onError: (err: Error) => setNotice(`오류: ${err.message}`),
  });

  const runNowMut = useMutation({
    mutationFn: (id: string) => useCases.schedules.runNow(id),
    onSuccess: (job) => {
      qc.invalidateQueries({ queryKey: ['schedules'] });
      qc.invalidateQueries({ queryKey: ['jobs'] });
      qc.invalidateQueries({ queryKey: ['job-stats'] });
      navigate(`/jobs/${job.id}`);
    },
    onError: (err: Error) => setNotice(`즉시 실행 실패: ${err.message}`),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">예약 스케줄</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            1회성 예약 또는 Cron 반복 일정으로 컨텐츠 워크플로를 자동 트리거합니다.
          </p>
        </div>
        <Link
          to="/blueprints"
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-xs transition-colors"
        >
          <Layers className="w-4 h-4" />
          워크플로에서 예약 추가
        </Link>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-lg bg-indigo-50 border border-indigo-200 text-xs text-indigo-900 flex items-center justify-between">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="font-semibold hover:underline"
          >
            닫기
          </button>
        </div>
      )}

      <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900">등록된 예약 ({schedules.length})</h2>
          <div className="flex flex-wrap items-center gap-1">
            {STATUS_TABS.map((t) => (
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
          <div className="p-10 text-center text-sm text-slate-500">예약 목록을 불러오는 중...</div>
        ) : schedules.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <CalendarClock className="w-9 h-9 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-700">등록된 예약 스케줄이 없습니다.</div>
            <p className="text-xs text-slate-500">
              &lsquo;컨텐츠 워크플로&rsquo;에서 &lsquo;컨텐츠 생성 실행&rsquo;을 누른 뒤 1회 예약 또는 반복 예약을 선택해 등록하세요.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {schedules.map((sch) => (
              <div
                key={sch.id}
                className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                      {sch.blueprint_name}
                    </span>
                    <ScheduleStatusBadge status={sch.status} />
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {sch.schedule_type === 'cron' ? (
                        <>
                          <Repeat className="w-3 h-3" />
                          {sch.cron_expr} ({sch.timezone})
                        </>
                      ) : (
                        <>
                          <CalendarClock className="w-3 h-3" />
                          1회 예약
                        </>
                      )}
                    </span>
                  </div>

                  <div className="text-sm font-bold text-slate-900 truncate">
                    {sch.title || `${sch.blueprint_name} 예약 작업`}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span>
                      다음 실행:{' '}
                      <strong className="text-slate-700">
                        {sch.next_run_at
                          ? new Date(sch.next_run_at).toLocaleString('ko-KR')
                          : '예정 없음'}
                      </strong>
                    </span>
                    <span>누적 실행: {sch.run_count}회</span>
                    {sch.last_run_at && (
                      <span>최근 실행: {new Date(sch.last_run_at).toLocaleString('ko-KR')}</span>
                    )}
                    {sch.last_job_id && (
                      <Link
                        to={`/jobs/${sch.last_job_id}`}
                        className="inline-flex items-center gap-1 text-indigo-600 hover:underline font-medium"
                      >
                        최근 작업 보기
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    )}
                  </div>

                  {sch.last_error && (
                    <div className="inline-flex items-center gap-1.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded px-2.5 py-1 mt-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span className="break-all">{sch.last_error}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={runNowMut.isPending}
                    onClick={() => runNowMut.mutate(sch.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                  >
                    <Play className="w-3.5 h-3.5" />
                    지금 실행
                  </button>

                  {sch.status === 'active' && (
                    <button
                      type="button"
                      disabled={pauseMut.isPending}
                      onClick={() => pauseMut.mutate(sch.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      일시정지
                    </button>
                  )}

                  {sch.status === 'paused' && (
                    <button
                      type="button"
                      disabled={resumeMut.isPending}
                      onClick={() => resumeMut.mutate(sch.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-medium"
                    >
                      <Play className="w-3.5 h-3.5" />
                      재개
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={deleteMut.isPending}
                    onClick={() => {
                      if (window.confirm('이 예약 스케줄을 삭제할까요?')) {
                        deleteMut.mutate(sch.id);
                      }
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    title="삭제"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

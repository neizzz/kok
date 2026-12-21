import type { CheckpointStatus, JobStatus } from '../../domain/entities/job.ts';
import type { ScheduleStatus } from '../../domain/entities/schedule.ts';

const JOB_STATUS_CONFIG: Record<JobStatus, { label: string; className: string }> = {
  queued: { label: '대기 중', className: 'bg-slate-100 text-slate-700 border-slate-200' },
  running: { label: '실행 중', className: 'bg-sky-50 text-sky-700 border-sky-200' },
  waiting_review: {
    label: '검토 대기',
    className: 'bg-amber-50 text-amber-800 border-amber-300 font-semibold',
  },
  completed: { label: '완료', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  discarded: { label: '폐기됨', className: 'bg-rose-50 text-rose-700 border-rose-200' },
  failed: { label: '실패', className: 'bg-red-100 text-red-800 border-red-300' },
};

const CP_STATUS_CONFIG: Record<CheckpointStatus, { label: string; className: string }> = {
  pending: { label: '검토 필요', className: 'bg-amber-50 text-amber-800 border-amber-300' },
  approved: { label: '승인됨', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  revised: { label: '재생성 요청', className: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  discarded: { label: '폐기됨', className: 'bg-rose-50 text-rose-700 border-rose-200' },
  expired: { label: '만료됨', className: 'bg-slate-100 text-slate-500 border-slate-200' },
};

export function JobStatusBadge({ status }: { status: JobStatus }) {
  const cfg = JOB_STATUS_CONFIG[status] ?? JOB_STATUS_CONFIG.queued;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs border ${cfg.className}`}
    >
      {status === 'waiting_review' && (
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
      )}
      {status === 'running' && (
        <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-ping" />
      )}
      {cfg.label}
    </span>
  );
}

export function CheckpointStatusBadge({ status }: { status: CheckpointStatus }) {
  const cfg = CP_STATUS_CONFIG[status] ?? CP_STATUS_CONFIG.pending;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border ${cfg.className}`}>
      {cfg.label}
    </span>
  );
}

const SCHEDULE_STATUS_CONFIG: Record<ScheduleStatus, { label: string; className: string }> = {
  active: { label: '활성', className: 'bg-emerald-50 text-emerald-700 border-emerald-200 font-medium' },
  paused: { label: '일시정지', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  completed: { label: '완료됨', className: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export function ScheduleStatusBadge({ status }: { status: ScheduleStatus }) {
  const cfg = SCHEDULE_STATUS_CONFIG[status] ?? SCHEDULE_STATUS_CONFIG.active;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs border ${cfg.className}`}>
      {status === 'active' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
      {cfg.label}
    </span>
  );
}

import type { CheckpointStatus, JobStatus } from '../../domain/entities/job.ts';

const JOB_STATUS_CONFIG: Record<JobStatus, { label: string; className: string }> = {
  queued: { label: '새벽 예약', className: 'bg-cream text-gold-deep border-gold-line font-semibold' },
  running: { label: '실행 중', className: 'bg-sea-tint text-sea border-sea-line' },
  waiting_review: {
    label: '검토 대기',
    className: 'bg-gold-tint text-gold-deep border-gold-line-strong font-semibold',
  },
  completed: { label: '저장됨', className: 'bg-olive-tint text-olive border-olive-line' },
  discarded: { label: '폐기됨', className: 'bg-clay-tint text-clay border-clay-line' },
  failed: { label: '실패', className: 'bg-clay-tint text-clay border-clay-line' },
};

const CP_STATUS_CONFIG: Record<CheckpointStatus, { label: string; className: string }> = {
  pending: { label: '검토 필요', className: 'bg-gold-tint text-gold-deep border-gold-line' },
  approved: { label: '저장됨', className: 'bg-olive-tint text-olive border-olive-line' },
  revised: { label: '수정 요청', className: 'bg-gold-tint text-gold-deep border-gold-line' },
  discarded: { label: '폐기됨', className: 'bg-clay-tint text-clay border-clay-line' },
  expired: { label: '만료됨', className: 'bg-soft text-muted border-line' },
};

export function JobStatusBadge({ status }: { status: JobStatus }) {
  const cfg = JOB_STATUS_CONFIG[status] ?? JOB_STATUS_CONFIG.queued;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs border ${cfg.className}`}
    >
      {status === 'waiting_review' && (
        <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse" />
      )}
      {status === 'running' && (
        <span className="w-1.5 h-1.5 rounded-full bg-sea animate-ping" />
      )}
      {cfg.label}
    </span>
  );
}

export function CheckpointStatusBadge({ status }: { status: CheckpointStatus }) {
  const cfg = CP_STATUS_CONFIG[status] ?? CP_STATUS_CONFIG.pending;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs border ${cfg.className}`}
    >
      {cfg.label}
    </span>
  );
}

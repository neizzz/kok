import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  GitBranch,
  Info,
  Loader2,
  Minus,
  PauseCircle,
  RefreshCw,
  ShieldAlert,
  Workflow,
} from 'lucide-react';
import type { JobStatus } from '../../domain/entities/job.ts';
import {
  formatDurationMs,
  formatElapsedSince,
  shouldDefaultExpandWorkflowProgress,
  shouldPollWorkflowProgress,
  type JobWorkflowProgress,
  type WorkflowNodeProgress,
  type WorkflowNodeStatus,
} from '../../domain/entities/workflowProgress.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';

interface WorkflowProgressPanelProps {
  jobId: string;
  jobStatus: JobStatus;
  hasWorkflowHint?: boolean;
}

const EXEC_STATUS_BADGE: Record<string, { label: string; className: string }> = {
  running: {
    label: '실행 중',
    className: 'bg-gold/15 text-gold border-gold/40',
  },
  waiting: {
    label: '대기 중',
    className: 'bg-gold/15 text-gold border-gold/40',
  },
  new: {
    label: '시작 중',
    className: 'bg-gold/15 text-gold border-gold/40',
  },
  success: {
    label: '완료',
    className: 'bg-olive/20 text-[#8fd19a] border-olive/50',
  },
  error: {
    label: '오류',
    className: 'bg-clay/20 text-[#f3a68c] border-clay/50',
  },
  crashed: {
    label: '중단됨',
    className: 'bg-clay/20 text-[#f3a68c] border-clay/50',
  },
  canceled: {
    label: '취소됨',
    className: 'bg-white/10 text-paper/70 border-white/20',
  },
};

function NodeStatusIcon({ status }: { status: WorkflowNodeStatus }) {
  switch (status) {
    case 'completed':
      return (
        <span className="w-6 h-6 rounded-full bg-olive/25 border border-olive/60 text-[#8fd19a] flex items-center justify-center shrink-0">
          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
        </span>
      );
    case 'running':
      return (
        <span className="relative w-6 h-6 rounded-full bg-gold/20 border border-gold text-gold flex items-center justify-center shrink-0">
          <span className="absolute inset-0 rounded-full bg-gold/25 animate-ping" />
          <Loader2 className="relative w-3.5 h-3.5 animate-spin" />
        </span>
      );
    case 'waiting':
      return (
        <span className="w-6 h-6 rounded-full bg-gold/15 border border-gold/60 text-gold flex items-center justify-center shrink-0">
          <PauseCircle className="w-3.5 h-3.5" />
        </span>
      );
    case 'error':
      return (
        <span className="w-6 h-6 rounded-full bg-clay/25 border border-clay/70 text-[#f3a68c] flex items-center justify-center shrink-0">
          <AlertTriangle className="w-3.5 h-3.5" />
        </span>
      );
    case 'skipped':
      return (
        <span className="w-6 h-6 rounded-full border border-dashed border-white/20 bg-white/[0.02] text-paper/35 flex items-center justify-center shrink-0">
          <Minus className="w-3 h-3" />
        </span>
      );
    default:
      return (
        <span className="w-6 h-6 rounded-full border border-white/20 bg-white/[0.03] text-paper/45 flex items-center justify-center shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-paper/35" />
        </span>
      );
  }
}

function nodeStatusLabel(node: WorkflowNodeProgress): string {
  switch (node.status) {
    case 'completed':
      return '완료';
    case 'running':
      return node.inferred ? '진행 중 (추정)' : '진행 중';
    case 'waiting':
      return '대기 중';
    case 'error':
      return '실패';
    case 'skipped':
      return node.disabled ? '비활성' : '건너뜀';
    default:
      return '대기';
  }
}

function WorkflowNodeRow({
  node,
  isLast,
  nowMs,
}: {
  node: WorkflowNodeProgress;
  isLast: boolean;
  nowMs: number;
}) {
  const isActive = node.status === 'running' || node.status === 'waiting';
  const isError = node.status === 'error';
  const isSkipped = node.status === 'skipped';

  const durationText =
    node.status === 'completed' || node.status === 'error'
      ? formatDurationMs(node.execution_time_ms)
      : isActive
        ? formatElapsedSince(node.start_time, nowMs)
        : '';

  const connectorColor =
    node.status === 'completed'
      ? 'bg-olive/50'
      : isActive
        ? 'bg-gold/50'
        : isError
          ? 'bg-clay/50'
          : 'bg-white/10';

  const rowBoxClass = isActive
    ? 'border-gold/55 bg-gold/[0.09] shadow-xs'
    : isError
      ? 'border-clay/55 bg-clay/[0.1]'
      : isSkipped
        ? 'border-white/[0.05] bg-white/[0.01] opacity-55'
        : node.status === 'completed'
          ? 'border-white/10 bg-white/[0.03]'
          : 'border-white/[0.06] bg-white/[0.015]';

  return (
    <li className="relative flex items-stretch gap-3">
      <div className="flex flex-col items-center pt-2.5 shrink-0">
        <NodeStatusIcon status={node.status} />
        {!isLast && <span className={`w-px flex-1 min-h-3 mt-1 ${connectorColor}`} aria-hidden />}
      </div>

      <div className={`flex-1 min-w-0 mb-2 rounded-lg border px-3 py-2.5 transition-colors ${rowBoxClass}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-mono text-paper/40 shrink-0">
                #{node.order}
              </span>
              <span
                className={`text-xs sm:text-sm font-semibold break-words ${
                  isSkipped
                    ? 'text-paper/50 line-through decoration-paper/30'
                    : isActive
                      ? 'text-gold-line'
                      : isError
                        ? 'text-[#f6b7a0]'
                        : 'text-paper'
                }`}
              >
                {node.name}
              </span>
              {node.runs_count > 1 && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono font-semibold text-paper/80 shrink-0">
                  ×{node.runs_count}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
              <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-paper/60 border border-white/[0.07]">
                {node.kind_label}
              </span>
              {node.branch_label && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-gold/10 text-gold/85 border border-gold/25">
                  <GitBranch className="w-2.5 h-2.5" />
                  {node.branch_label}
                </span>
              )}
              <span
                className={`font-medium ${
                  isActive
                    ? 'text-gold'
                    : isError
                      ? 'text-[#f3a68c]'
                      : node.status === 'completed'
                        ? 'text-[#8fd19a]'
                        : 'text-paper/45'
                }`}
              >
                {nodeStatusLabel(node)}
              </span>
            </div>
          </div>

          {durationText && (
            <span
              className={`shrink-0 inline-flex items-center gap-1 text-[11px] font-mono pt-0.5 ${
                isActive ? 'text-gold font-semibold' : 'text-paper/55'
              }`}
            >
              <Clock className="w-3 h-3 opacity-70" />
              {durationText}
            </span>
          )}
        </div>

        {node.error_message && (
          <div className="mt-2 px-2.5 py-2 rounded bg-clay/15 border border-clay/35 text-[11px] text-[#f6b7a0] break-all leading-relaxed">
            {node.error_message}
          </div>
        )}
      </div>
    </li>
  );
}

export function WorkflowProgressPanel({
  jobId,
  jobStatus,
  hasWorkflowHint = true,
}: WorkflowProgressPanelProps) {
  const qc = useQueryClient();
  const { useCases } = useAppServices();
  const defaultExpanded = shouldDefaultExpandWorkflowProgress(jobStatus);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [errorBranchOpen, setErrorBranchOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const prevExecStatusRef = useRef<string | null>(null);

  // 작업이 running/failed로 전환되면 패널을 자동으로 펼친다.
  useEffect(() => {
    if (shouldDefaultExpandWorkflowProgress(jobStatus)) {
      setExpanded(true);
    }
  }, [jobStatus]);

  const query = useQuery<JobWorkflowProgress>({
    queryKey: ['job-workflow-progress', jobId],
    queryFn: () => useCases.jobs.getJobWorkflowProgress(jobId),
    enabled: Boolean(jobId) && expanded,
    refetchInterval: (q) => (shouldPollWorkflowProgress(jobStatus, q.state.data) ? 3000 : false),
    meta: { silentError: true },
  });

  const progress = query.data;
  const isLive =
    jobStatus === 'running' ||
    progress?.execution_status === 'running' ||
    progress?.execution_status === 'waiting';

  // 실행 중일 때 1초마다 경과 시간 갱신
  useEffect(() => {
    if (!expanded || !isLive) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [expanded, isLive]);

  // n8n 실행 상태가 진행 중 → 종단 상태로 전환되면 job 상세 쿼리도 즉시 갱신
  useEffect(() => {
    const nextStatus = progress?.execution_status?.toLowerCase() ?? null;
    const prevStatus = prevExecStatusRef.current;
    prevExecStatusRef.current = nextStatus;

    if (
      prevStatus &&
      (prevStatus === 'running' || prevStatus === 'waiting' || prevStatus === 'new') &&
      nextStatus &&
      nextStatus !== 'running' &&
      nextStatus !== 'waiting' &&
      nextStatus !== 'new'
    ) {
      void qc.invalidateQueries({ queryKey: ['job', jobId] });
      void qc.invalidateQueries({ queryKey: ['jobs'] });
      void qc.invalidateQueries({ queryKey: ['job-stats'] });
    }
  }, [progress?.execution_status, jobId, qc]);

  const hasTriggeredErrorHandler = Boolean(
    progress?.error_handler_nodes.some((n) => n.status !== 'pending' && n.status !== 'skipped'),
  );
  useEffect(() => {
    if (hasTriggeredErrorHandler) {
      setErrorBranchOpen(true);
    }
  }, [hasTriggeredErrorHandler]);

  // 완료/폐기 상태에서 워크플로 힌트도 없고 접혀 있으면 가볍게만 노출
  if (!hasWorkflowHint && !defaultExpanded && !expanded) {
    return null;
  }

  const execBadge = progress?.execution_status
    ? EXEC_STATUS_BADGE[progress.execution_status.toLowerCase()]
    : null;
  const externalUrl = progress?.execution_url ?? progress?.workflow_url ?? null;
  const activeNodes = progress
    ? [...progress.nodes, ...progress.error_handler_nodes].filter(
        (n) => n.status === 'running' || n.status === 'waiting',
      )
    : [];
  const totalElapsed =
    progress?.started_at && !progress.stopped_at
      ? formatElapsedSince(progress.started_at, nowMs)
      : progress?.started_at && progress.stopped_at
        ? formatDurationMs(Date.parse(progress.stopped_at) - Date.parse(progress.started_at))
        : '';

  return (
    <section
      className="rounded-xl border border-white/12 bg-charcoal shadow-sm overflow-hidden"
      aria-label="워크플로 실행 상세"
    >
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/[0.08] bg-white/[0.02]">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
        >
          <span className="w-7 h-7 rounded-lg bg-gold/15 border border-gold/30 text-gold flex items-center justify-center shrink-0">
            <Workflow className="w-4 h-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs sm:text-sm font-bold text-paper truncate">
                {progress?.workflow_name ?? '워크플로 진행 상세'}
              </span>
              {execBadge && (
                <span
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${execBadge.className}`}
                >
                  {isLive && <span className="w-1.5 h-1.5 rounded-full bg-gold animate-pulse" />}
                  {execBadge.label}
                </span>
              )}
              {progress?.available && progress.summary.total_steps > 0 && (
                <span className="text-[11px] font-mono text-paper/65 shrink-0">
                  {progress.summary.completed_steps}/{progress.summary.total_steps} 단계 (
                  {progress.summary.progress_percent}%)
                </span>
              )}
            </div>
            {!expanded && (
              <div className="text-[11px] text-paper/50 truncate mt-0.5">
                {progress?.current_nodes.length
                  ? `현재 진행 중: ${progress.current_nodes.join(', ')}`
                  : '클릭하여 전체 워크플로 노드와 실행 내역 보기'}
              </div>
            )}
          </div>
          {expanded ? (
            <ChevronDown className="w-4 h-4 text-paper/55 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-paper/55 shrink-0" />
          )}
        </button>

        {expanded && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void query.refetch()}
              disabled={query.isFetching}
              title="워크플로 상태 새로고침"
              aria-label="워크플로 상태 새로고침"
              className="p-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] text-paper/75 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${query.isFetching ? 'animate-spin' : ''}`} />
            </button>
            {externalUrl && (
              <a
                href={useCases.settings.resolveExternalUrl(externalUrl)}
                target="_blank"
                rel="noreferrer"
                title="n8n에서 열기"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/[0.09] text-[11px] font-medium text-paper/80 transition-colors"
              >
                <span className="hidden sm:inline">n8n</span>
                <ExternalLink className="w-3.5 h-3.5 text-gold" />
              </a>
            )}
          </div>
        )}
      </div>

      {expanded && (
        <div className="p-4 space-y-4">
          {query.isLoading && !progress ? (
            <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-paper/55">
              <Loader2 className="w-5 h-5 animate-spin text-gold" />
              <span>n8n 워크플로 진행 상태를 불러오는 중...</span>
            </div>
          ) : !progress || !progress.available ? (
            <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-3 flex items-start gap-2.5 text-xs text-paper/70">
              <Info className="w-4 h-4 text-gold shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0">
                <div>
                  {progress?.reason ??
                    '워크플로 진행 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'}
                </div>
                {jobStatus === 'running' && (
                  <div className="text-[11px] text-paper/45">
                    3초마다 자동으로 실행 상태를 다시 확인합니다.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* 진행률 바 + 요약 메타 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs flex-wrap">
                  <div className="flex items-center gap-2 text-paper/80">
                    <span className="font-semibold text-paper">
                      전체 {progress.summary.total_steps}단계 중 {progress.summary.completed_steps}단계 완료
                    </span>
                    {progress.summary.skipped_steps > 0 && (
                      <span className="text-[11px] text-paper/45">
                        (건너뜀 {progress.summary.skipped_steps})
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5 text-[11px] font-mono text-paper/60">
                    {totalElapsed && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-gold/80" />
                        {progress.stopped_at ? `총 ${totalElapsed}` : `경과 ${totalElapsed}`}
                      </span>
                    )}
                    <span className="font-bold text-gold">{progress.summary.progress_percent}%</span>
                  </div>
                </div>

                <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      progress.summary.error_steps > 0
                        ? 'bg-clay'
                        : progress.summary.progress_percent >= 100
                          ? 'bg-olive'
                          : 'bg-gold'
                    } ${isLive ? 'animate-pulse' : ''}`}
                    style={{
                      width: `${Math.max(
                        progress.summary.progress_percent,
                        isLive && progress.summary.total_steps > 0 ? 6 : 0,
                      )}%`,
                    }}
                  />
                </div>
              </div>

              {/* 현재 실행 중인 노드 강조 배너 */}
              {activeNodes.length > 0 && (
                <div className="rounded-lg border border-gold/45 bg-gold/[0.1] px-3.5 py-2.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-gold">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    현재 진행 중인 노드
                  </div>
                  <div className="space-y-1">
                    {activeNodes.map((node) => {
                      const elapsed = formatElapsedSince(node.start_time, nowMs);
                      return (
                        <div
                          key={node.id}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <span className="font-bold text-paper break-words">
                              #{node.order} {node.name}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-black/25 text-[10px] text-paper/75">
                              {node.kind_label}
                            </span>
                            {node.inferred && (
                              <span className="px-1.5 py-0.5 rounded bg-gold/20 text-[10px] text-gold">
                                다음 단계 추정
                              </span>
                            )}
                          </div>
                          {elapsed && (
                            <span className="shrink-0 font-mono text-[11px] text-gold font-semibold">
                              {elapsed}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 실시간 진행 데이터 미수신 또는 구조 전용 안내 배너 */}
              {(progress.availability === 'no_progress_data' ||
                progress.availability === 'workflow_only') &&
                progress.reason && (
                  <div className="rounded-lg border border-gold/30 bg-gold/[0.06] px-3 py-2.5 flex items-start gap-2 text-[11px] text-paper/75 leading-relaxed">
                    <Info className="w-3.5 h-3.5 text-gold shrink-0 mt-0.5" />
                    <span>{progress.reason}</span>
                  </div>
                )}

              {/* 메인 파이프라인 전체 노드 리스트 */}
              {progress.nodes.length > 0 && (
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-paper/45 mb-2.5">
                    워크플로 노드 ({progress.nodes.length})
                  </div>
                  <ol className="space-y-0">
                    {progress.nodes.map((node, idx) => (
                      <WorkflowNodeRow
                        key={node.id}
                        node={node}
                        isLast={idx === progress.nodes.length - 1}
                        nowMs={nowMs}
                      />
                    ))}
                  </ol>
                </div>
              )}

              {/* 오류 처리 분기 (기본 접힘, 실제 실행/실패 시 자동 펼침) */}
              {progress.error_handler_nodes.length > 0 && (
                <div
                  className={`rounded-lg border ${
                    hasTriggeredErrorHandler
                      ? 'border-clay/45 bg-clay/[0.06]'
                      : 'border-white/[0.08] bg-white/[0.015]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setErrorBranchOpen((v) => !v)}
                    aria-expanded={errorBranchOpen}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs"
                  >
                    <span
                      className={`inline-flex items-center gap-1.5 font-medium ${
                        hasTriggeredErrorHandler ? 'text-[#f3a68c]' : 'text-paper/55'
                      }`}
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      오류 처리 분기 ({progress.error_handler_nodes.length}개 노드)
                      {hasTriggeredErrorHandler && (
                        <span className="px-1.5 py-0.5 rounded bg-clay/25 text-[10px] font-semibold text-[#f6b7a0]">
                          실행됨
                        </span>
                      )}
                    </span>
                    {errorBranchOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-paper/45" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-paper/45" />
                    )}
                  </button>
                  {errorBranchOpen && (
                    <div className="px-3 pb-2 pt-1">
                      <ol className="space-y-0">
                        {progress.error_handler_nodes.map((node, idx) => (
                          <WorkflowNodeRow
                            key={node.id}
                            node={node}
                            isLast={idx === progress.error_handler_nodes.length - 1}
                            nowMs={nowMs}
                          />
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, CheckCircle2, ExternalLink, Loader2 } from 'lucide-react';
import {
  buildAutoRouteNextStepPayload,
  buildInstructionInputs,
  computeSwipeQueue,
  findPendingCheckpoint,
  type SwipeDecisionAction,
} from '../../domain/entities/job.ts';
import type { TriggerNextStepsInput } from '../../application/ports/gateways.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';
import { SwipeCardDeck, type SwipeDeckItem } from '../components/SwipeCardDeck.tsx';

export function InboxPage() {
  const qc = useQueryClient();
  const { useCases, clock } = useAppServices();
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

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

  const { data: waitingJobs = [], isLoading } = useQuery({
    queryKey: ['jobs', 'waiting_review'],
    queryFn: () => useCases.jobs.listJobs({ status: 'waiting_review' }),
    refetchInterval: 5000,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ['projects'],
    queryFn: () => useCases.projects.listProjects(),
    staleTime: 10_000,
  });

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const { visibleJobs, validSkippedIds } = useMemo(
    () => computeSwipeQueue({ waitingJobs, skippedIds, dismissedIds }),
    [waitingJobs, skippedIds, dismissedIds],
  );

  const prefetchJobs = visibleJobs.slice(0, 5);
  const detailQueries = useQueries({
    queries: prefetchJobs.map((job) => ({
      queryKey: ['job', job.id],
      queryFn: () => useCases.jobs.getJobDetail(job.id),
      staleTime: 10_000,
    })),
  });

  const deckItems: SwipeDeckItem[] = visibleJobs.map((job, idx) => {
    const query = idx < detailQueries.length ? detailQueries[idx] : undefined;
    const detail = query?.data;
    return {
      job,
      project: job.project_id ? (projectMap.get(job.project_id) ?? null) : null,
      detail,
      pendingCheckpoint: findPendingCheckpoint(detail),
      isLoadingDetail: Boolean(query?.isLoading && !detail),
    };
  });

  const decisionMut = useMutation({
    mutationFn: (params: {
      jobId: string;
      checkpointId: string;
      action: SwipeDecisionAction;
    }) => useCases.jobs.submitSwipeDecision(params),
    onMutate: ({ jobId }) => {
      setDismissedIds((prev) => (prev.includes(jobId) ? prev : [...prev, jobId]));
    },
    onSuccess: (updated, { jobId }) => {
      qc.setQueryData(['job', jobId], updated);
      qc.invalidateQueries({ queryKey: ['jobs'] });
      qc.invalidateQueries({ queryKey: ['job-stats'] });
    },
    onError: (_err, { jobId }) => {
      setDismissedIds((prev) => prev.filter((id) => id !== jobId));
    },
  });

  const nextStepsMut = useMutation({
    mutationFn: (params: { jobId: string; payload: TriggerNextStepsInput }) =>
      useCases.jobs.triggerNextSteps(params.jobId, params.payload),
    onMutate: ({ jobId }) => {
      setDismissedIds((prev) => (prev.includes(jobId) ? prev : [...prev, jobId]));
    },
    onSuccess: (res, { jobId }) => {
      qc.setQueryData(['job', jobId], res.parent);
      qc.invalidateQueries({ queryKey: ['jobs'] });
      qc.invalidateQueries({ queryKey: ['job-stats'] });
    },
    onError: (_err, { jobId }) => {
      setDismissedIds((prev) => prev.filter((id) => id !== jobId));
    },
  });

  const handleDecide = (item: SwipeDeckItem, action: SwipeDecisionAction) => {
    if (!item.pendingCheckpoint) return;
    decisionMut.mutate({
      jobId: item.job.id,
      checkpointId: item.pendingCheckpoint.id,
      action,
    });
  };

  const handleRunNextSteps = (
    item: SwipeDeckItem,
    actionIds: string[],
    instruction = '',
  ) => {
    nextStepsMut.mutate({
      jobId: item.job.id,
      payload: {
        action_ids: actionIds,
        inputs: buildInstructionInputs(instruction),
        save_before_run: true,
      },
    });
  };

  const handleRunWithInstruction = (item: SwipeDeckItem, instruction: string) => {
    if (!instruction.trim()) return;
    nextStepsMut.mutate({
      jobId: item.job.id,
      payload: buildAutoRouteNextStepPayload({
        instruction,
        saveBeforeRun: true,
      }),
    });
  };

  const handleSkipNext = () => {
    const current = visibleJobs[0];
    if (!current || visibleJobs.length <= 1) return;
    setSkippedIds((prev) => [...prev.filter((id) => id !== current.id), current.id]);
  };

  const handleRestorePrevious = () => {
    if (validSkippedIds.length === 0) return;
    const lastId = validSkippedIds[validSkippedIds.length - 1];
    setSkippedIds((prev) => prev.filter((id) => id !== lastId));
  };

  const inProgressCount = (stats?.running ?? 0) + (stats?.queued ?? 0);
  const savedCount = stats?.completed ?? 0;

  return (
    <div className="min-h-[calc(100dvh-9rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex flex-col items-center justify-center py-2">
      {inProgressCount > 0 && (
        <Link
          to="/saved?view=all&status=running"
          className="mb-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-medium text-sky-700 transition-colors"
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          진행 중인 작업 {inProgressCount}건
        </Link>
      )}

      {isLoading ? (
        <div className="py-20 flex flex-col items-center gap-3 text-sm text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
          컨텐츠 피드를 불러오는 중...
        </div>
      ) : deckItems.length > 0 ? (
        <SwipeCardDeck
          items={deckItems}
          skippedCount={validSkippedIds.length}
          now={clock.now()}
          isSubmitting={decisionMut.isPending || nextStepsMut.isPending}
          onDecide={handleDecide}
          onRunNextSteps={handleRunNextSteps}
          onRunWithInstruction={handleRunWithInstruction}
          onSkipNext={handleSkipNext}
          onRestorePrevious={handleRestorePrevious}
        />
      ) : (
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6 text-slate-500" />
          </div>
          <div className="space-y-1">
            <h1 className="text-base font-bold text-slate-900">검토 대기 중인 피드가 없습니다</h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              n8n 워크플로에서 새 컨텐츠가 생성되면 이곳에 표시됩니다. 저장함에서 보관된 컨텐츠를 확인하거나 다음 단계를 실행할 수 있습니다.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
            <Link
              to="/saved"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors"
            >
              <Bookmark className="w-4 h-4" />
              저장함 ({savedCount})
            </Link>
            {settings?.n8n_public_url && (
              <a
                href={useCases.settings.resolveExternalUrl(settings.n8n_public_url)}
                target="_blank"
                rel="noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
              >
                n8n 에디터 열기
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, CheckCircle2, ExternalLink, Loader2, Moon } from 'lucide-react';
import { computeSwipeQueue, findPendingCheckpoint, type SwipeDecisionAction } from '../../domain/entities/job.ts';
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

  const handleDecide = (item: SwipeDeckItem, action: SwipeDecisionAction) => {
    if (!item.pendingCheckpoint) return;
    decisionMut.mutate({
      jobId: item.job.id,
      checkpointId: item.pendingCheckpoint.id,
      action,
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

  const runningCount = stats?.running ?? 0;
  const queuedCount = stats?.queued ?? 0;
  const savedCount = stats?.completed ?? 0;

  const hasDeck = !isLoading && deckItems.length > 0;

  return (
    <div
      className={`w-full min-h-[calc(100dvh-4.25rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex flex-col items-center ${
        hasDeck ? 'justify-start' : 'justify-center py-2'
      }`}
    >
      {(runningCount > 0 || queuedCount > 0) && (
        <div className="mb-2.5 flex flex-wrap items-center justify-center gap-2">
          {runningCount > 0 && (
            <Link
              to="/saved?view=all&status=running"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded border border-sea-line bg-sea-tint hover:bg-sea-tint text-xs font-medium text-sea transition-colors"
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              진행 중인 작업 {runningCount}건
            </Link>
          )}
          {queuedCount > 0 && (
            <Link
              to="/saved?view=all&status=queued"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-gold-line bg-cream hover:bg-gold-tint text-xs font-semibold text-gold-deep transition-colors"
            >
              <Moon className="w-3.5 h-3.5" />
              새벽 예약 {queuedCount}건
            </Link>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="py-20 flex flex-col items-center gap-3 text-sm text-muted">
          <Loader2 className="w-6 h-6 animate-spin text-faint" />
          컨텐츠 피드를 불러오는 중...
        </div>
      ) : deckItems.length > 0 ? (
        <SwipeCardDeck
          items={deckItems}
          skippedCount={validSkippedIds.length}
          now={clock.now()}
          isSubmitting={decisionMut.isPending}
          onDecide={handleDecide}
          onSkipNext={handleSkipNext}
          onRestorePrevious={handleRestorePrevious}
        />
      ) : (
        <div className="w-full max-w-md rounded-[10px] border border-line bg-white p-8 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-soft flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6 text-muted" />
          </div>
          <div className="space-y-1">
            <h1 className="text-base font-bold text-ink">검토 대기 중인 피드가 없습니다</h1>
            <p className="text-xs text-muted leading-relaxed">
              n8n 워크플로에서 새 컨텐츠가 생성되면 이곳에 표시됩니다. 저장함에서 보관된 컨텐츠를 확인하거나 다음 단계를 실행할 수 있습니다.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
            <Link
              to="/saved"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-line-soft bg-white hover:bg-cream text-charcoal text-xs font-semibold transition-colors"
            >
              <Bookmark className="w-4 h-4" />
              저장함 ({savedCount})
            </Link>
            {settings?.n8n_public_url && (
              <a
                href={useCases.settings.resolveExternalUrl(settings.n8n_public_url)}
                target="_blank"
                rel="noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-white hover:bg-cream border border-line-soft text-charcoal text-xs font-semibold transition-colors"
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

import { useMemo, useState } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, Loader2 } from 'lucide-react';
import { computeSwipeQueue, findPendingCheckpoint, type SwipeDecisionAction } from '../../domain/entities/job.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';
import { SwipeCardDeck, type SwipeDeckItem } from '../components/SwipeCardDeck.tsx';
import { decisionRegistry } from '../state/decisionRegistry.ts';

export function InboxPage() {
  const qc = useQueryClient();
  const { useCases, clock } = useAppServices();
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const [decisionTick, setDecisionTick] = useState(0);
  const touchRegistry = () => setDecisionTick((v) => v + 1);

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

  const inFlightJobIds = useMemo(
    () => decisionRegistry.activeJobIds(clock.now().getTime()),
    [clock, decisionTick, waitingJobs],
  );

  const { visibleJobs, validSkippedIds } = useMemo(
    () => computeSwipeQueue({ waitingJobs, skippedIds, inFlightJobIds }),
    [waitingJobs, skippedIds, inFlightJobIds],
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
      detailError: Boolean(query?.isError && !detail),
      retryDetail: query ? () => void query.refetch() : undefined,
    };
  });

  const decisionMut = useMutation({
    mutationFn: (params: {
      jobId: string;
      checkpointId: string;
      action: SwipeDecisionAction;
    }) => useCases.jobs.submitSwipeDecision(params),
    onSuccess: (updated, { jobId }) => {
      qc.setQueryData(['job', jobId], updated);
    },
    onError: (_err, { checkpointId }) => {
      decisionRegistry.end(checkpointId);
    },
    onSettled: async (_data, _err, { checkpointId }) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['jobs'] }),
        qc.invalidateQueries({ queryKey: ['job-stats'] }),
      ]);
      decisionRegistry.end(checkpointId);
      touchRegistry();
    },
  });

  const handleDecide = (item: SwipeDeckItem, action: SwipeDecisionAction) => {
    const checkpoint = item.pendingCheckpoint;
    if (!checkpoint) return;
    const nowMs = clock.now().getTime();
    if (decisionRegistry.isPending(checkpoint.id, nowMs)) return;
    decisionRegistry.begin(item.job.id, checkpoint.id, nowMs);
    touchRegistry();
    decisionMut.mutate({
      jobId: item.job.id,
      checkpointId: checkpoint.id,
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

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col items-center justify-start">
      {isLoading ? (
        <div className="py-20 flex flex-col items-center gap-3 text-sm text-muted">
          <Loader2 className="w-6 h-6 animate-spin text-faint" />
          컨텐츠 피드를 불러오는 중...
        </div>
      ) : (
        <>
          <SwipeCardDeck
            items={deckItems}
            skippedCount={validSkippedIds.length}
            runningCount={runningCount}
            queuedCount={queuedCount}
            now={clock.now()}
            isSubmitting={decisionMut.isPending}
            onDecide={handleDecide}
            onSkipNext={handleSkipNext}
            onRestorePrevious={handleRestorePrevious}
          />
          {deckItems.length === 0 && (
            <div className="flex-1 min-h-0 w-full flex flex-col items-center justify-center gap-6 px-6 -mt-4 text-center">
              <div className="relative w-36 h-[100px]" aria-hidden>
                <div className="absolute inset-x-5 top-5 h-[72px] rotate-[-8deg] rounded-xl border border-paper/10 bg-paper/[0.04]" />
                <div className="absolute inset-x-3 top-3 h-[72px] rotate-[5deg] rounded-xl border border-paper/15 bg-paper/[0.08]" />
                <div className="absolute inset-x-0 top-0 h-[72px] rounded-xl border border-gold-line bg-charcoal shadow-lg shadow-black/40 flex flex-col items-center justify-center gap-2.5">
                  <span className="w-9 h-9 rounded-full bg-gold-tint border border-gold-line flex items-center justify-center">
                    <CheckCircle2 className="w-5 h-5 text-gold-deep" />
                  </span>
                  <span className="block w-14 h-1.5 rounded-full bg-soft" />
                </div>
              </div>
              <div className="space-y-1.5">
                <h1 className="text-base font-bold text-paper">검토 대기 중인 피드가 없습니다</h1>
                <p className="text-xs text-paper/55 leading-relaxed max-w-[290px] mx-auto">
                  n8n 워크플로에서 새 컨텐츠가 생성되면 이곳에 표시됩니다. 저장함에서 보관된 컨텐츠를 확인하거나 다음 단계를 실행할 수 있습니다.
                </p>
              </div>
              {settings?.n8n_public_url && (
                <a
                  href={useCases.settings.resolveExternalUrl(settings.n8n_public_url)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-paper/20 bg-white/[0.05] hover:bg-white/[0.1] hover:border-gold/50 text-paper text-xs font-semibold transition-colors"
                >
                  n8n 에디터 열기
                  <ExternalLink className="w-3.5 h-3.5 text-gold" />
                </a>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

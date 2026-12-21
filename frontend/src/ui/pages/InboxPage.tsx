import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, CheckCircle2, Layers, Loader2 } from 'lucide-react';
import {
  computeSwipeQueue,
  findPendingCheckpoint,
  type SwipeDecisionAction,
} from '../../domain/entities/job.ts';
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

  const { data: waitingJobs = [], isLoading } = useQuery({
    queryKey: ['jobs', 'waiting_review'],
    queryFn: () => useCases.jobs.listJobs({ status: 'waiting_review' }),
    refetchInterval: 5000,
  });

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

  const inProgressCount = (stats?.running ?? 0) + (stats?.queued ?? 0);
  const savedCount = stats?.completed ?? 0;

  return (
    <div className="min-h-[calc(100vh-10rem)] flex flex-col items-center justify-center py-2">
      {inProgressCount > 0 && (
        <Link
          to="/saved?view=all&status=running"
          className="mb-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-medium text-sky-700 transition-colors"
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          컨텐츠 생성 중 {inProgressCount}건
        </Link>
      )}

      {isLoading ? (
        <div className="py-20 flex flex-col items-center gap-3 text-sm text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
          피드를 불러오는 중...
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
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6 text-slate-500" />
          </div>
          <div className="space-y-1">
            <h1 className="text-base font-bold text-slate-900">검토 대기 중인 카드가 없습니다</h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              새 워크플로를 실행하거나 저장된 컨텐츠 목록을 확인하세요.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
            <Link
              to="/saved"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors"
            >
              <Bookmark className="w-4 h-4" />
              저장됨 ({savedCount})
            </Link>
            <Link
              to="/blueprints"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
            >
              <Layers className="w-4 h-4" />
              새 컨텐츠 생성
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

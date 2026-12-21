import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  FileText,
  Loader2,
  Trash2,
} from 'lucide-react';
import { buildCardPreview, formatRelativeTime } from '../../domain/entities/artifact.ts';
import {
  canExecuteAction,
  type Checkpoint,
  type Job,
  type JobDetail,
  type SwipeDecisionAction,
} from '../../domain/entities/job.ts';

export interface SwipeDeckItem {
  job: Job;
  detail?: JobDetail;
  pendingCheckpoint?: Checkpoint;
  isLoadingDetail: boolean;
}

interface SwipeCardDeckProps {
  items: SwipeDeckItem[];
  skippedCount: number;
  now: Date;
  isSubmitting: boolean;
  onDecide: (item: SwipeDeckItem, action: SwipeDecisionAction) => void;
  onSkipNext: () => void;
  onRestorePrevious: () => void;
}

const SWIPE_THRESHOLD = 95;
const FLY_OUT_X = 460;

export function SwipeCardDeck({
  items,
  skippedCount,
  now,
  isSubmitting,
  onDecide,
  onSkipNext,
  onRestorePrevious,
}: SwipeCardDeckProps) {
  const activeItem = items[0];
  const backItems = items.slice(1, 3);
  const remainingCount = Math.max(0, items.length - 1);

  const [dragX, setDragX] = useState(0);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [exitDirection, setExitDirection] = useState<'left' | 'right' | null>(null);

  const pointerStartRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const dragLockedRef = useRef<'horizontal' | 'vertical' | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  const activeJobId = activeItem?.job.id;

  useEffect(() => {
    setDragX(0);
    setDragY(0);
    setIsDragging(false);
    setExitDirection(null);
    pointerStartRef.current = null;
    dragLockedRef.current = null;
  }, [activeJobId]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, []);

  const canApprove = canExecuteAction(activeItem?.pendingCheckpoint, 'approve');
  const canDiscard = canExecuteAction(activeItem?.pendingCheckpoint, 'discard');
  const canInteract = Boolean(activeItem) && !isSubmitting && exitDirection === null;

  const triggerAction = (action: SwipeDecisionAction) => {
    if (!activeItem || !canInteract) return;
    if (action === 'approve' && !canApprove) return;
    if (action === 'discard' && !canDiscard) return;

    const dir = action === 'approve' ? 'right' : 'left';
    setIsDragging(false);
    setExitDirection(dir);
    setDragX(dir === 'right' ? FLY_OUT_X : -FLY_OUT_X);

    exitTimerRef.current = window.setTimeout(() => {
      onDecide(activeItem, action);
    }, 180);
  };

  useEffect(() => {
    if (!activeItem) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        triggerAction('discard');
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        triggerAction('approve');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!activeItem) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteract) return;
    const target = e.target as HTMLElement;
    if (target.closest('a, button, input, textarea')) return;

    pointerStartRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    dragLockedRef.current = null;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (!dragLockedRef.current) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      dragLockedRef.current = Math.abs(dx) >= Math.abs(dy) ? 'horizontal' : 'vertical';
    }

    if (dragLockedRef.current !== 'horizontal') return;

    setIsDragging(true);
    setDragX(dx);
    setDragY(dy * 0.12);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId) return;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const finalDx = dragX;
    pointerStartRef.current = null;
    dragLockedRef.current = null;
    setIsDragging(false);

    if (finalDx >= SWIPE_THRESHOLD && canApprove) {
      triggerAction('approve');
      return;
    }
    if (finalDx <= -SWIPE_THRESHOLD && canDiscard) {
      triggerAction('discard');
      return;
    }

    setDragX(0);
    setDragY(0);
  };

  const swipeProgress = Math.min(1, Math.abs(dragX) / SWIPE_THRESHOLD);
  const swipeIntent: 'left' | 'right' | null =
    dragX > 16 ? 'right' : dragX < -16 ? 'left' : null;
  const rotation = Math.max(-12, Math.min(12, dragX / 22));

  const artifact = activeItem.pendingCheckpoint?.artifact ?? activeItem.job.final_artifact;
  const preview = buildCardPreview(activeItem.job, artifact, 4);

  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col items-center">
      <div className="mb-5 flex items-center gap-2">
        {skippedCount > 0 ? (
          <button
            type="button"
            onClick={onRestorePrevious}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            이전 항목 (+{skippedCount})
          </button>
        ) : (
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-slate-200 bg-white text-xs font-medium text-slate-500">
            대기 카드 {items.length}건
            {remainingCount > 0 && <span className="text-slate-400">(+{remainingCount})</span>}
          </div>
        )}
      </div>

      <div className="w-full flex items-center justify-center gap-3 sm:gap-5">
        <button
          type="button"
          disabled={!canInteract || !canDiscard}
          onClick={() => triggerAction('discard')}
          className={`hidden sm:flex flex-col items-center justify-center gap-1.5 w-20 py-4 rounded-xl border transition-all shrink-0 ${
            swipeIntent === 'left'
              ? 'border-rose-400 bg-rose-50 text-rose-700 scale-105'
              : 'border-slate-200 bg-white text-slate-500 hover:border-rose-300 hover:text-rose-600 hover:bg-rose-50/50'
          } disabled:opacity-40`}
          aria-label="버리기"
        >
          <Trash2 className="w-5 h-5" />
          <span className="text-xs font-semibold">버리기</span>
        </button>

        <div className="relative w-full max-w-md pt-4">
          {backItems
            .slice()
            .reverse()
            .map((backItem, reverseIdx) => {
              const depth = backItems.length - reverseIdx;
              const translateY = depth === 1 ? -10 : -20;
              const scale = depth === 1 ? 0.96 : 0.92;
              return (
                <div
                  key={backItem.job.id}
                  aria-hidden="true"
                  style={{
                    transform: `translateY(${translateY}px) scale(${scale})`,
                  }}
                  className="pointer-events-none absolute inset-x-0 top-4 bottom-0 rounded-2xl border border-slate-200 bg-white shadow-xs transition-transform duration-200"
                />
              );
            })}

          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            style={{
              transform: `translate3d(${dragX}px, ${dragY}px, 0) rotate(${rotation}deg)`,
              transition: isDragging
                ? 'none'
                : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease',
              opacity: exitDirection ? 0 : 1,
            }}
            className={`relative z-10 select-none touch-pan-y rounded-2xl border-2 bg-white shadow-sm overflow-hidden cursor-grab active:cursor-grabbing ${
              swipeIntent === 'left'
                ? 'border-rose-400'
                : swipeIntent === 'right'
                  ? 'border-emerald-400'
                  : 'border-slate-200'
            }`}
          >
            {swipeIntent && (
              <div
                style={{ opacity: Math.max(0.25, swipeProgress) }}
                className={`pointer-events-none absolute top-4 z-20 px-3 py-1 rounded-full text-xs font-bold border shadow-xs ${
                  swipeIntent === 'right'
                    ? 'left-4 bg-emerald-50 text-emerald-700 border-emerald-300'
                    : 'right-4 bg-rose-50 text-rose-700 border-rose-300'
                }`}
              >
                {swipeIntent === 'right' ? '저장하기 →' : '← 버리기'}
              </div>
            )}

            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold truncate max-w-[70%]">
                  {preview.category}
                </span>
                <span className="text-xs text-slate-400 shrink-0">
                  {formatRelativeTime(activeItem.job.updated_at, now)}
                </span>
              </div>

              <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug break-words">
                {preview.title}
              </h2>

              {preview.thumbnailUrl && (
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[16/9]">
                  <img
                    src={preview.thumbnailUrl}
                    alt={preview.title}
                    draggable={false}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              {activeItem.isLoadingDetail ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  산출물 내용을 불러오는 중...
                </div>
              ) : preview.bullets.length > 0 ? (
                <ul className="space-y-2 text-sm text-slate-700 leading-relaxed">
                  {preview.bullets.map((line, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-slate-400 mt-0.5 shrink-0">•</span>
                      <span className="line-clamp-2 break-words">{line}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-400 py-2">
                  요약 본문이 없습니다. 상세 화면에서 전체 산출물을 확인하세요.
                </p>
              )}

              {preview.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {preview.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-medium"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-400 truncate">
                  {activeItem.pendingCheckpoint
                    ? `v${activeItem.pendingCheckpoint.version} · ${activeItem.pendingCheckpoint.step_name}`
                    : activeItem.job.blueprint_name}
                </span>
                <Link
                  to={`/jobs/${activeItem.job.id}`}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-700 shrink-0"
                >
                  <FileText className="w-3.5 h-3.5" />
                  상세 · 수정
                </Link>
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={!canInteract || !canApprove}
          onClick={() => triggerAction('approve')}
          className={`hidden sm:flex flex-col items-center justify-center gap-1.5 w-20 py-4 rounded-xl border transition-all shrink-0 ${
            swipeIntent === 'right'
              ? 'border-emerald-400 bg-emerald-50 text-emerald-700 scale-105'
              : 'border-slate-200 bg-white text-slate-500 hover:border-emerald-300 hover:text-emerald-700 hover:bg-emerald-50/50'
          } disabled:opacity-40`}
          aria-label="저장하기"
        >
          <Bookmark className="w-5 h-5" />
          <span className="text-xs font-semibold inline-flex items-center gap-0.5">
            저장하기
            <ArrowRight className="w-3 h-3" />
          </span>
        </button>
      </div>

      <div className="mt-5 w-full max-w-md flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={!canInteract || !canDiscard}
          onClick={() => triggerAction('discard')}
          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-sm font-semibold disabled:opacity-40 transition-colors"
        >
          <Trash2 className="w-4 h-4" />
          버리기
        </button>

        {items.length > 1 && (
          <button
            type="button"
            disabled={!canInteract}
            onClick={onSkipNext}
            className="inline-flex items-center justify-center gap-1 py-2.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 text-xs font-medium disabled:opacity-40 transition-colors"
            title="다음 카드로 넘기기"
          >
            건너뛰기
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          disabled={!canInteract || !canApprove}
          onClick={() => triggerAction('approve')}
          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-emerald-200 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-40 transition-colors"
        >
          <Bookmark className="w-4 h-4" />
          저장하기
        </button>
      </div>

      <p className="mt-3 text-[11px] text-slate-400 text-center">
        왼쪽 스와이프(←): 버리기 · 오른쪽 스와이프(→): 저장하기
      </p>
    </div>
  );
}

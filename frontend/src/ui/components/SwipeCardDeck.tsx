import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Moon,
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
import { getProjectColorOption, type Project } from '../../domain/entities/project.ts';
import { HoloboxStageEmbed } from './HoloboxStageEmbed.tsx';

export interface SwipeDeckItem {
  job: Job;
  project?: Project | null;
  detail?: JobDetail;
  pendingCheckpoint?: Checkpoint;
  isLoadingDetail: boolean;
  detailError: boolean;
  retryDetail?: () => void;
}

interface SwipeCardDeckProps {
  items: SwipeDeckItem[];
  skippedCount: number;
  runningCount: number;
  queuedCount: number;
  now: Date;
  isSubmitting: boolean;
  onDecide: (item: SwipeDeckItem, action: SwipeDecisionAction) => void;
  onSkipNext: () => void;
  onRestorePrevious: () => void;
}

const SWIPE_THRESHOLD = 95;
const TAP_SLOP_PX = 8;
const FLY_OUT_X = 520;

function CardFace({
  item,
  now,
  mediaIdx,
  onMediaSelect,
}: {
  item: SwipeDeckItem;
  now: Date;
  mediaIdx: number;
  onMediaSelect: (idx: number) => void;
}) {
  const artifact = item.pendingCheckpoint?.artifact ?? item.job.final_artifact;
  const preview = buildCardPreview(item.job, artifact, 5);
  const projectColor = item.project ? getProjectColorOption(item.project.color) : null;

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden px-4 pt-4 pb-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center px-2 py-0.5 rounded bg-gold-tint text-[10px] font-bold tracking-wide text-gold-deep shrink-0">
            {preview.category}
          </span>
          {item.project && projectColor && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted min-w-0">
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${projectColor.dotClass}`} />
              <span className="truncate max-w-[110px]">{item.project.name}</span>
            </span>
          )}
        </div>
        <span className="text-[11px] text-faint shrink-0">
          {formatRelativeTime(item.job.updated_at, now)}
        </span>
      </div>

      <h2 className="text-lg sm:text-xl font-bold text-paper leading-snug break-words">
        {preview.title}
      </h2>

      {preview.rigViewer ? (
        <div className="relative rounded-lg overflow-hidden border border-line bg-[#0b101d] aspect-[16/10]">
          {preview.rigViewer.thumbnailUrl ? (
            <img
              src={preview.rigViewer.thumbnailUrl}
              alt={preview.rigViewer.title}
              draggable={false}
              className="w-full h-full object-cover opacity-85"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs text-paper/60">
              원본 영상 ↔ 뼈대·얼굴 리깅 비교
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/35 flex flex-col justify-between p-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-full bg-gold text-ink text-[10px] font-extrabold">
                원본 ↔ 리깅 비교 플레이어
              </span>
              {preview.rigViewer.estimatedBpm && (
                <span className="px-2 py-0.5 rounded-full bg-black/70 text-[#ffd60a] text-[10px] font-semibold">
                  ~{preview.rigViewer.estimatedBpm} BPM
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-white">
              <span className="font-semibold">
                뼈대 {Math.round(preview.rigViewer.bodyDetectionRate * 100)}% · 얼굴{' '}
                {Math.round(preview.rigViewer.faceDetectionRate * 100)}%
              </span>
              <span className="text-[10px] text-gold font-medium">탭해서 나란히 재생 &gt;</span>
            </div>
          </div>
        </div>
      ) : preview.holoboxEmbed ? (
        <HoloboxStageEmbed config={preview.holoboxEmbed} variant="card" disablePointerEvents />
      ) : preview.mediaImages.length > 1 ? (
        <div className="space-y-2">
          {(() => {
            const safeIdx = Math.min(mediaIdx, preview.mediaImages.length - 1);
            const currentImg = preview.mediaImages[safeIdx] ?? preview.mediaImages[0];
            return (
              <>
                <div className="relative rounded-lg overflow-hidden border border-line bg-soft aspect-[4/3]">
                  <img
                    src={currentImg.url}
                    alt={currentImg.caption || preview.title}
                    draggable={false}
                    className="w-full h-full object-contain"
                  />
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-ink/75 text-white text-[10px] font-semibold">
                    시안 {safeIdx + 1}/{preview.mediaImages.length}
                  </span>
                  {currentImg.caption && (
                    <div className="absolute inset-x-0 bottom-0 bg-ink/70 px-2.5 py-1 text-[11px] text-white truncate">
                      {currentImg.caption}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {preview.mediaImages.slice(0, 5).map((img, idx) => {
                    const isActive = idx === safeIdx;
                    return (
                      <button
                        key={`${img.url}-${idx}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onMediaSelect(idx);
                        }}
                        className={`relative rounded overflow-hidden border aspect-square bg-soft transition-all ${
                          isActive
                            ? 'border-gold ring-2 ring-gold/60'
                            : 'border-line opacity-75 hover:opacity-100'
                        }`}
                        title={img.caption || `시안 #${idx + 1}`}
                      >
                        <img
                          src={img.url}
                          alt={img.caption || `시안 #${idx + 1}`}
                          draggable={false}
                          className="w-full h-full object-cover object-top"
                        />
                        <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-ink/75 text-white text-[9px] font-bold">
                          #{idx + 1}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            );
          })()}
        </div>
      ) : (
        preview.thumbnailUrl && (
          <div className="rounded-lg overflow-hidden border border-line bg-soft aspect-[16/9]">
            <img
              src={preview.thumbnailUrl}
              alt={preview.title}
              draggable={false}
              className="w-full h-full object-cover"
            />
          </div>
        )
      )}

      <div className="flex-1 min-h-0 space-y-3 overflow-hidden">
      {item.detailError ? (
        <div data-no-card-nav className="py-6 flex flex-col items-center gap-2 text-xs text-faint">
          <span>컨텐츠 상세를 불러오지 못했습니다. 스와이프는 상세 로드 후 가능합니다.</span>
          {item.retryDetail && (
            <button
              type="button"
              onClick={item.retryDetail}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-line-soft bg-charcoal hover:bg-cream text-paper text-xs font-semibold transition-colors"
            >
              <Loader2 className="w-3 h-3" />
              다시 시도
            </button>
          )}
        </div>
      ) : item.isLoadingDetail ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs text-faint">
          <Loader2 className="w-4 h-4 animate-spin" />
          컨텐츠 내용을 불러오는 중...
        </div>
      ) : preview.bullets.length > 0 ? (
        <div className="line-clamp-5 break-words text-sm text-body leading-relaxed">
          {preview.bullets.map((line, idx) => (
            <Fragment key={idx}>
              <span className="text-faint">• </span>
              {line}
              {idx < preview.bullets.length - 1 && <br />}
            </Fragment>
          ))}
        </div>
      ) : (
        <p className="text-sm text-faint py-2">
          요약 본문이 없습니다. 카드를 눌러 상세 화면에서 전체 컨텐츠를 확인하세요.
        </p>
      )}
      </div>

      {preview.tags.length > 0 && (
        <div className="shrink-0 pt-2 mt-auto flex flex-wrap gap-1.5 border-t border-soft">
          {preview.tags.slice(0, 6).map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center px-1.5 py-0.5 rounded bg-soft text-[10px] font-medium text-muted"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}

    </div>
  );
}

function CardSkeleton() {
  return (
    <div aria-hidden className="flex-1 min-h-0 px-4 pt-4 pb-3 space-y-3 animate-pulse">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <div className="h-4 w-14 rounded bg-soft" />
          <div className="h-3 w-20 rounded bg-soft" />
        </div>
        <div className="h-3 w-10 rounded bg-soft" />
      </div>
      <div className="space-y-1.5 pt-1">
        <div className="h-5 w-4/5 rounded bg-soft" />
        <div className="h-5 w-3/5 rounded bg-soft" />
      </div>
      <div className="rounded-lg bg-soft aspect-[16/9]" />
      <div className="space-y-2 pt-1">
        <div className="h-3 w-full rounded bg-soft" />
        <div className="h-3 w-5/6 rounded bg-soft" />
        <div className="h-3 w-2/3 rounded bg-soft" />
      </div>
    </div>
  );
}

export function SwipeCardDeck({
  items,
  skippedCount,
  runningCount,
  queuedCount,
  now,
  isSubmitting,
  onDecide,
  onSkipNext,
  onRestorePrevious,
}: SwipeCardDeckProps) {
  const navigate = useNavigate();
  const activeItem = items[0];
  const remainingCount = Math.max(0, items.length - 1);

  const [dragX, setDragX] = useState(0);
  const [statusIdx, setStatusIdx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [exitAction, setExitAction] = useState<'approve' | 'discard' | null>(null);
  const [activeMediaIdx, setActiveMediaIdx] = useState(0);

  const pointerStartRef = useRef<{
    id: number;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const pendingExitRunRef = useRef<(() => void) | null>(null);

  const activeJobId = activeItem?.job.id;

  useEffect(() => {
    setDragX(0);
    setIsDragging(false);
    setExitAction(null);
    setActiveMediaIdx(0);
    pointerStartRef.current = null;
  }, [activeJobId]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
      const pendingRun = pendingExitRunRef.current;
      pendingExitRunRef.current = null;
      if (pendingRun) pendingRun();
    };
  }, []);

  const statusItems = [
    runningCount > 0
      ? {
          key: 'running',
          to: '/saved?view=all&status=running',
          label: `진행 ${runningCount}건`,
          cls: 'border-sea-line bg-sea-tint text-sea',
          icon: <Loader2 className="w-3 h-3 animate-spin" />,
        }
      : null,
    queuedCount > 0
      ? {
          key: 'queued',
          to: '/saved?view=all&status=queued',
          label: `예약 ${queuedCount}건`,
          cls: 'border-gold-line bg-gold-tint text-gold-deep',
          icon: <Moon className="w-3 h-3" />,
        }
      : null,
  ].filter((s): s is NonNullable<typeof s> => s !== null);

  useEffect(() => {
    if (statusItems.length < 2) return;
    const timer = window.setInterval(() => {
      setStatusIdx((i) => (i + 1) % statusItems.length);
    }, 3000);
    return () => window.clearInterval(timer);
  });

  const canApprove = canExecuteAction(activeItem?.pendingCheckpoint, 'approve');
  const canDiscard = canExecuteAction(activeItem?.pendingCheckpoint, 'discard');
  const canInteract = Boolean(activeItem) && !isSubmitting && exitAction === null;

  const triggerAction = (action: SwipeDecisionAction) => {
    if (!activeItem || !canInteract) return;
    if (action === 'approve' && !canApprove) return;
    if (action === 'discard' && !canDiscard) return;

    setIsDragging(false);
    setExitAction(action);
    setDragX(action === 'approve' ? FLY_OUT_X : -FLY_OUT_X);

    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
    }
    pendingExitRunRef.current = () => onDecide(activeItem, action);
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      const pendingRun = pendingExitRunRef.current;
      pendingExitRunRef.current = null;
      if (pendingRun) pendingRun();
    }, 220);
  };

  const sawSubmittingRef = useRef(false);
  useEffect(() => {
    if (isSubmitting) {
      sawSubmittingRef.current = true;
      return;
    }
    if (!sawSubmittingRef.current) return;
    sawSubmittingRef.current = false;
    if (exitAction !== null) {
      setExitAction(null);
      setDragX(0);
      setIsDragging(false);
    }
  }, [isSubmitting, exitAction]);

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

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteract) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const target = e.target as HTMLElement;
    if (target.closest('a, button, input, textarea, select, [data-no-card-nav]')) return;

    pointerStartRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (!start.moved) {
      if (Math.hypot(dx, dy) < TAP_SLOP_PX) return;
      start.moved = true;
    }

    setIsDragging(true);
    setDragX(dx);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId) return;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const wasTap = !start.moved;
    const finalDx = e.clientX - start.x;
    pointerStartRef.current = null;
    setIsDragging(false);

    if (wasTap) {
      setDragX(0);
      if (activeItem) navigate(`/jobs/${activeItem.job.id}`);
      return;
    }

    if (finalDx >= SWIPE_THRESHOLD && canApprove) {
      triggerAction('approve');
      return;
    }
    if (finalDx <= -SWIPE_THRESHOLD && canDiscard) {
      triggerAction('discard');
      return;
    }

    setDragX(0);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId) return;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    pointerStartRef.current = null;
    setIsDragging(false);
    setDragX(0);
  };

  const activeVisualIntent: 'approve' | 'discard' | null =
    exitAction ?? (dragX > 14 ? 'approve' : dragX < -14 ? 'discard' : null);
  const swipeProgress = exitAction
    ? 1
    : Math.min(1, Math.abs(dragX) / SWIPE_THRESHOLD);
  const isApproveTriggered =
    activeVisualIntent === 'approve' &&
    canApprove &&
    (exitAction === 'approve' || dragX >= SWIPE_THRESHOLD);
  const isDiscardTriggered =
    activeVisualIntent === 'discard' &&
    canDiscard &&
    (exitAction === 'discard' || dragX <= -SWIPE_THRESHOLD);
  const isTriggered = isApproveTriggered || isDiscardTriggered;
  const rotation = Math.max(-14, Math.min(14, dragX / 20));

  const deckCards = items.slice(0, 3);
  const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

  return (
    <div className={`w-full max-w-md mx-auto flex flex-col items-center ${items.length > 0 ? 'flex-1 sm:flex-none' : 'flex-none'}`}>
      <div className="relative mb-2 w-full flex items-center justify-center gap-2">
        {(statusItems.length > 0 || skippedCount > 0) && (
          <div className="absolute left-0 flex items-center gap-1">
            {statusItems.length > 0 && (
              <Link
                key={statusItems[statusIdx % statusItems.length]?.key}
                to={statusItems[statusIdx % statusItems.length]?.to ?? '/'}
                className={`rotating-status inline-flex items-center gap-1 h-7 px-2 rounded-full border text-[11px] font-semibold transition-colors ${
                  statusItems[statusIdx % statusItems.length]?.cls ?? ''
                }`}
              >
                {statusItems[statusIdx % statusItems.length]?.icon}
                {statusItems[statusIdx % statusItems.length]?.label}
              </Link>
            )}
            {skippedCount > 0 && (
              <button
                type="button"
                disabled={!canInteract}
                onClick={onRestorePrevious}
                className="inline-flex items-center gap-0.5 h-8 px-2.5 text-[11px] font-semibold text-paper/70 hover:text-gold transition-colors disabled:opacity-40"
                title="건너뛴 카드로 복귀"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                이전 {skippedCount}
              </button>
            )}
          </div>
        )}
        <span className="text-xs font-medium tracking-wide text-paper/60">
          남은 피드 <span className="text-sm font-extrabold text-gold">{remainingCount}</span>개
        </span>
        {items.length > 1 ? (
          <button
            type="button"
            disabled={!canInteract}
            onClick={onSkipNext}
            className="absolute right-0 inline-flex items-center gap-0.5 h-8 px-2.5 text-[11px] font-semibold text-paper/70 hover:text-gold transition-colors disabled:opacity-40"
            title="다음 카드로 넘기기"
          >
            건너뛰기
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="absolute right-0 inline-flex items-center gap-0.5 h-8 px-2.5 text-[11px] font-semibold text-paper/70 opacity-40"
            title="다음 카드로 넘기기"
          >
            건너뛰기
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {deckCards.length > 0 && (
      <div className="relative isolate w-full flex-1 min-h-0">
        {deckCards.map((item, idx) => {
          const isFront = idx === 0;
          const isPromoted = !isFront && exitAction !== null && idx === 1;
          const atFrontPose = isFront || isPromoted;
          const lift = atFrontPose ? 0 : swipeProgress * (idx === 1 ? 4 : 3);
          const pose = atFrontPose
            ? { left: 0, right: 0, top: 14, bottom: 0 }
            : idx === 1
              ? { left: 10, right: 10, top: 7, bottom: 7 }
              : { left: 20, right: 20, top: 0, bottom: 14 };

          const frontBorder = isApproveTriggered
            ? 'border-olive ring-4 ring-olive/40 shadow-2xl shadow-olive/30'
            : isDiscardTriggered
              ? 'border-clay ring-4 ring-clay/40 shadow-2xl shadow-clay/30'
              : activeVisualIntent === 'approve'
                ? 'border-olive shadow-lg shadow-olive/15'
                : activeVisualIntent === 'discard'
                  ? 'border-clay shadow-lg shadow-clay/15'
                  : 'border-gold-tint/90 shadow-[0_0_18px_rgba(0,229,255,0.18)]';

          return (
            <div
              key={item.job.id}
              aria-hidden={!isFront}
              {...(isFront
                ? {
                    onPointerDown: handlePointerDown,
                    onPointerMove: handlePointerMove,
                    onPointerUp: handlePointerUp,
                    onPointerCancel: handlePointerCancel,
                  }
                : {})}
              style={{
                ...pose,
                position: 'absolute',
                transform: isFront
                  ? `translate3d(${dragX}px, 0, 0) rotate(${rotation}deg)`
                  : `translateY(${lift}px)`,
                transition: isDragging
                  ? 'border-color 150ms ease, box-shadow 150ms ease'
                  : `transform 260ms ${EASE}, left 260ms ${EASE}, right 260ms ${EASE}, top 260ms ${EASE}, bottom 260ms ${EASE}, opacity 220ms ease 40ms, border-color 150ms ease, box-shadow 150ms ease`,
                opacity: isFront ? (exitAction ? 0 : 1) : 1,
                zIndex: isFront ? 30 : isPromoted ? 25 : 20 - idx * 10,
              }}
              className={`flex flex-col select-none touch-none rounded-[10px] overflow-hidden ${
                isFront || isPromoted ? 'bg-[#0e1526]' : idx === 1 ? 'bg-[#0a101d]' : 'bg-[#070b14]'
              } ${
                isFront ? (isDragging ? 'cursor-grabbing' : 'cursor-pointer') : 'pointer-events-none'
              } ${
                isFront
                  ? `border-2 ${frontBorder}`
                  : 'border border-gold-line/80 shadow-xs'
              } ${isPromoted ? 'border-gold-tint/90 shadow-[0_0_18px_rgba(0,229,255,0.18)]' : ''}`}
            >
              {isFront && activeVisualIntent && (
                <div
                  style={{ opacity: isTriggered ? 1 : swipeProgress * 0.7 }}
                  className={`pointer-events-none absolute inset-0 z-20 transition-colors duration-150 ${
                    activeVisualIntent === 'approve'
                      ? isApproveTriggered
                        ? 'bg-olive/20'
                        : 'bg-olive/10'
                      : activeVisualIntent === 'discard'
                        ? isDiscardTriggered
                          ? 'bg-clay/20'
                          : 'bg-clay/10'
                        : 'bg-gold/20'
                  }`}
                />
              )}

              {isFront ? (
                <CardFace
                  item={item}
                  now={now}
                  mediaIdx={activeMediaIdx}
                  onMediaSelect={setActiveMediaIdx}
                />
              ) : (
                <CardSkeleton />
              )}
            </div>
          );
        })}
      </div>
      )}

      {activeVisualIntent && (
        <div
          style={{
            opacity: isTriggered ? 1 : Math.max(0.35, swipeProgress),
            transform: `scale(${isTriggered ? 1.1 : 0.88 + swipeProgress * 0.14})`,
          }}
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center transition-transform duration-150"
        >
          <div
            className={`inline-flex items-center gap-2 rounded-[10px] border-2 px-5 py-2.5 text-base font-extrabold tracking-tight shadow-xl backdrop-blur-xs ${
              activeVisualIntent === 'approve'
                ? isApproveTriggered
                  ? 'border-olive-line bg-olive text-white shadow-olive/40'
                  : 'border-olive bg-white/95 text-olive'
                : isDiscardTriggered
                  ? 'border-clay-line bg-clay text-white shadow-clay/40'
                  : 'border-clay bg-white/95 text-clay'
            }`}
          >
            {activeVisualIntent === 'approve' ? (
              <>
                <Bookmark className="w-5 h-5 fill-current" />
                <span>저장하기</span>
              </>
            ) : (
              <>
                <Trash2 className="w-5 h-5" />
                <span>버리기</span>
              </>
            )}
          </div>
        </div>
      )}

    </div>
  );
}

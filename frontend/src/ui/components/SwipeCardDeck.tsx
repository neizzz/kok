import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileText,
  Loader2,
  Play,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { buildCardPreview, formatRelativeTime } from '../../domain/entities/artifact.ts';
import {
  canExecuteAction,
  type Checkpoint,
  type Job,
  type JobDetail,
  type NextStepAction,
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
}

interface SwipeCardDeckProps {
  items: SwipeDeckItem[];
  skippedCount: number;
  now: Date;
  isSubmitting: boolean;
  onDecide: (item: SwipeDeckItem, action: SwipeDecisionAction) => void;
  onRunNextSteps: (item: SwipeDeckItem, actionIds: string[], instruction?: string) => void;
  onRunWithInstruction: (item: SwipeDeckItem, instruction: string) => void;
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
  onRunNextSteps,
  onRunWithInstruction,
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
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedStepIds, setSelectedStepIds] = useState<string[]>([]);
  const [instruction, setInstruction] = useState('');

  const pointerStartRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const dragLockedRef = useRef<'horizontal' | 'vertical' | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  const activeJobId = activeItem?.job.id;

  useEffect(() => {
    setDragX(0);
    setDragY(0);
    setIsDragging(false);
    setExitDirection(null);
    setPickerOpen(false);
    setSelectedStepIds([]);
    setInstruction('');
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

  const nextSteps: NextStepAction[] =
    activeItem?.detail?.next_steps ?? activeItem?.job.next_steps ?? [];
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

  const triggerNextSteps = (actionIds: string[]) => {
    if (!activeItem || !canInteract || actionIds.length === 0) return;
    const trimmedInstruction = instruction.trim();
    setIsDragging(false);
    setExitDirection('right');
    setDragX(FLY_OUT_X);

    exitTimerRef.current = window.setTimeout(() => {
      onRunNextSteps(activeItem, actionIds, trimmedInstruction);
    }, 180);
  };

  const triggerAutoRouteInstruction = () => {
    const trimmedInstruction = instruction.trim();
    if (!activeItem || !canInteract || !trimmedInstruction) return;
    setIsDragging(false);
    setExitDirection('right');
    setDragX(FLY_OUT_X);

    exitTimerRef.current = window.setTimeout(() => {
      onRunWithInstruction(activeItem, trimmedInstruction);
    }, 180);
  };

  const toggleStepSelection = (id: string) => {
    setSelectedStepIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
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
    if (target.closest('a, button, input, textarea, iframe')) return;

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
  const projectColor = activeItem.project
    ? getProjectColorOption(activeItem.project.color)
    : null;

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
            대기 피드 {items.length}건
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
                <div className="flex items-center gap-1.5 min-w-0 max-w-[75%]">
                  {activeItem.project && projectColor && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-xs font-semibold truncate max-w-[55%] ${projectColor.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${projectColor.dotClass}`} />
                      <span className="truncate">{activeItem.project.name}</span>
                    </span>
                  )}
                  <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold truncate">
                    {preview.category}
                  </span>
                </div>
                <span className="text-xs text-slate-400 shrink-0">
                  {formatRelativeTime(activeItem.job.updated_at, now)}
                </span>
              </div>

              <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug break-words">
                {preview.title}
              </h2>

              {preview.holoboxEmbed ? (
                <HoloboxStageEmbed
                  config={preview.holoboxEmbed}
                  variant="card"
                  disablePointerEvents={isDragging}
                />
              ) : (
                preview.thumbnailUrl && (
                  <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[16/9]">
                    <img
                      src={preview.thumbnailUrl}
                      alt={preview.title}
                      draggable={false}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )
              )}

              {activeItem.isLoadingDetail ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  컨텐츠 내용을 불러오는 중...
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
                  요약 본문이 없습니다. 상세 화면에서 전체 컨텐츠를 확인하세요.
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
                  {nextSteps.length > 0
                    ? `다음 단계 ${nextSteps.length}개 연결됨`
                    : activeItem.job.source_name}
                </span>
                <Link
                  to={`/jobs/${activeItem.job.id}`}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-700 shrink-0"
                >
                  <FileText className="w-3.5 h-3.5" />
                  상세 · 편집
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

      <div className="mt-5 w-full max-w-md space-y-2.5">
        <div className="flex items-center justify-between gap-2">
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

        <div className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs space-y-2">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="지침 입력 (예: 봉프로 스타일 춤 챌린지로 변환해줘)"
              className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              disabled={!canInteract || !instruction.trim()}
              onClick={triggerAutoRouteInstruction}
              title="지침에 맞는 워크플로를 자동으로 선택해 실행합니다"
              className="shrink-0 inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              자동 실행
            </button>
          </div>
          {instruction.trim() && nextSteps.length > 0 && (
            <p className="text-[11px] text-indigo-600 px-0.5">
              아래 다음 단계 버튼을 누르면 입력한 지침이 함께 전달됩니다.
            </p>
          )}
        </div>

        {nextSteps.length === 1 && nextSteps[0] && (
          <button
            type="button"
            disabled={!canInteract}
            onClick={() => triggerNextSteps([nextSteps[0].id])}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-sm font-semibold shadow-xs transition-colors"
          >
            <Play className="w-4 h-4" />
            다음 단계 실행: {nextSteps[0].label}
          </button>
        )}

        {nextSteps.length > 1 && (
          <div className="rounded-xl border border-indigo-200 bg-white overflow-hidden shadow-xs">
            <button
              type="button"
              onClick={() => setPickerOpen((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2 px-4 py-2.5 bg-indigo-50/70 hover:bg-indigo-50 text-indigo-800 text-sm font-semibold transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <Play className="w-4 h-4" />
                다음 단계 선택 실행 ({nextSteps.length}개 중 선택)
              </span>
              {pickerOpen ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {pickerOpen && (
              <div className="p-3 space-y-2 border-t border-indigo-100">
                {nextSteps.map((step) => {
                  const checked = selectedStepIds.includes(step.id);
                  return (
                    <div
                      key={step.id}
                      className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border transition-colors ${
                        checked
                          ? 'border-indigo-400 bg-indigo-50/60'
                          : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleStepSelection(step.id)}
                        className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                      >
                        <span
                          className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold text-slate-900 truncate">
                            {step.label}
                          </span>
                          {step.description && (
                            <span className="block text-[11px] text-slate-500 line-clamp-1">
                              {step.description}
                            </span>
                          )}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={!canInteract}
                        onClick={() => triggerNextSteps([step.id])}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-indigo-600 hover:text-white border border-slate-200 hover:border-indigo-600 text-slate-700 text-xs font-semibold transition-colors disabled:opacity-40"
                      >
                        실행
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}

                {selectedStepIds.length > 0 && (
                  <button
                    type="button"
                    disabled={!canInteract}
                    onClick={() => triggerNextSteps(selectedStepIds)}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    선택한 {selectedStepIds.length}개 단계 일괄 실행
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <p className="mt-3 text-[11px] text-slate-400 text-center">
        왼쪽 스와이프(←): 버리기 · 오른쪽 스와이프(→): 저장하기
      </p>
    </div>
  );
}

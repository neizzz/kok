import { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Loader2,
  Moon,
  Play,
  Send,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import type { TriggerNextStepsInput } from '../../application/ports/gateways.ts';
import {
  buildAutoRouteNextStepPayload,
  buildInstructionInputs,
  type Checkpoint,
  type DecisionAction,
  type ExecutionMode,
  type JobStatus,
  type NextStepAction,
} from '../../domain/entities/job.ts';
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from './buttonStyles.ts';

const QUICK_INSTRUCTION_CHIPS = [
  '봉프로 말투로 텐션 높여 방송 대본 재구성해줘',
  '비비·또리·봉프로 춤·노래 챌린지 제작안 만들어줘',
  '신규 방송인 페르소나 기획안 만들어줘',
  '구글 트렌드 KR 최신 리포트 다시 수집해줘',
];

interface DecisionPanelProps {
  jobStatus: JobStatus;
  pendingCheckpoint?: Checkpoint;
  hasArtifactEdited?: boolean;
  isSubmittingDecision: boolean;
  isDiscarding: boolean;
  onDecision: (action: DecisionAction, feedback?: string) => void;
  onDiscardJob: () => void;
  onOpenNextSteps: () => void;
}

export function DecisionPanel({
  jobStatus,
  pendingCheckpoint,
  hasArtifactEdited,
  isSubmittingDecision,
  isDiscarding,
  onDecision,
  onDiscardJob,
  onOpenNextSteps,
}: DecisionPanelProps) {
  const isWaiting = jobStatus === 'waiting_review' && Boolean(pendingCheckpoint);
  const isQueued = jobStatus === 'queued';
  const canRunNextSteps = isWaiting || jobStatus === 'completed';

  if (!isWaiting && !isQueued && jobStatus !== 'completed') {
    return null;
  }

  // 액션 버튼은 항상 한 줄: 폭이 좁아지면 라벨만 잘라낸다 (flex-1 로 균등 배분, 넓은 화면에선 과하게 늘리지 않음)
  const pillBase =
    'inline-flex min-w-0 max-w-[220px] flex-1 items-center justify-center gap-1.5 h-11 px-3 rounded-full text-sm font-semibold overflow-hidden transition-colors disabled:cursor-not-allowed';
  const pillNext = `${pillBase} bg-gold-deep text-white hover:bg-ink disabled:opacity-40`;
  const pillDiscard = `${pillBase} bg-clay text-white hover:bg-brick disabled:opacity-40`;
  const pillSave = `${pillBase} bg-olive text-white hover:bg-olive-deep shadow-xs disabled:opacity-40`;
  const pillDone = `${pillBase} bg-olive/25 text-white/50`;
  const pillQueued = `${pillBase} bg-gold/25 text-gold/60`;

  return (
    <div className="space-y-2">
      {hasArtifactEdited && (
        <div className="flex justify-end">
          <span className="px-2.5 py-1 rounded-full bg-gold/15 border border-gold/40 text-gold text-[11px] font-semibold">
            수정본 반영됨
          </span>
        </div>
      )}

      <div className="flex flex-nowrap items-stretch justify-end gap-2">
        {isQueued ? (
          <>
            <button
              type="button"
              disabled={isDiscarding}
              onClick={() => {
                if (window.confirm('이 새벽작업 예약을 취소하시겠습니까?')) {
                  onDiscardJob();
                }
              }}
              className={pillDiscard}
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span className="truncate">예약 취소</span>
            </button>
            <button type="button" disabled className={pillQueued}>
              <Moon className="w-4 h-4 shrink-0" />
              <span className="truncate">예약됨</span>
            </button>
          </>
        ) : (
          <>
            {canRunNextSteps && (
              <button
                type="button"
                disabled={isSubmittingDecision || isDiscarding}
                onClick={onOpenNextSteps}
                className={pillNext}
              >
                <ChevronRight className="w-4 h-4 shrink-0" />
                <span className="truncate">다음 단계</span>
              </button>
            )}

            <button
              type="button"
              disabled={isSubmittingDecision || isDiscarding}
              onClick={() => {
                if (
                  window.confirm(
                    isWaiting
                      ? '이 컨텐츠를 버리시겠습니까?'
                      : '저장된 컨텐츠를 버리시겠습니까?',
                  )
                ) {
                  if (isWaiting) {
                    onDecision('discard');
                  } else {
                    onDiscardJob();
                  }
                }
              }}
              className={pillDiscard}
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span className="truncate">버리기</span>
            </button>

            {isWaiting ? (
              <button
                type="button"
                disabled={isSubmittingDecision || !pendingCheckpoint?.available_actions.includes('approve')}
                onClick={() => onDecision('approve')}
                className={pillSave}
              >
                {isSubmittingDecision ? (
                  <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                ) : (
                  <Bookmark className="w-4 h-4 shrink-0" />
                )}
                <span className="truncate">{isSubmittingDecision ? '저장됨' : '저장하기'}</span>
              </button>
            ) : (
              <button type="button" disabled className={pillDone}>
                <Bookmark className="w-4 h-4 shrink-0 fill-current" />
                <span className="truncate">저장됨</span>
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

interface NextStepsPanelProps {
  nextSteps: NextStepAction[];
  isWaiting: boolean;
  isTriggeringNextSteps: boolean;
  onTriggerNextSteps: (payload: TriggerNextStepsInput) => void;
}

export function NextStepsPanel({
  nextSteps,
  isWaiting,
  isTriggeringNextSteps,
  onTriggerNextSteps,
}: NextStepsPanelProps) {
  const [selectedStepIds, setSelectedStepIds] = useState<string[]>([]);
  const [instruction, setInstruction] = useState('');
  const [executionMode, setExecutionMode] = useState<ExecutionMode>('immediate');
  const [customWebhook, setCustomWebhook] = useState('');
  const [customLabel, setCustomLabel] = useState('');

  const toggleStep = (id: string) => {
    setSelectedStepIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  return (
    <div className="space-y-4">
      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-soft/70 border border-line">
        <button
          type="button"
          onClick={() => setExecutionMode('immediate')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
            executionMode === 'immediate'
              ? 'bg-ink text-white'
              : 'text-muted hover:text-ink'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          즉시 실행
        </button>
        <button
          type="button"
          onClick={() => setExecutionMode('nightly')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
            executionMode === 'nightly'
              ? 'bg-gold-deep text-white'
              : 'text-muted hover:text-ink'
          }`}
        >
          <Moon className="w-3.5 h-3.5" />
          새벽작업 예약 (01:00)
        </button>
      </div>

      <div className="rounded-lg border border-line bg-cream/70 p-3.5 space-y-2.5">
        <label className="text-xs font-semibold text-charcoal">
          실행 지침 (프롬프트 · 선택 입력)
        </label>
        <textarea
          rows={2}
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="예: 이 트렌드를 봉프로 말투로 3분 방송 대본으로 재구성해줘 / 또리 버전 춤 챌린지 제작안 만들어줘"
          className="w-full rounded-lg border border-line-soft bg-white px-3 py-2 text-xs text-charcoal placeholder:text-faint focus:border-gold focus:outline-none"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_INSTRUCTION_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setInstruction(chip)}
                className="px-2 py-1 rounded-md bg-white hover:bg-gold-tint border border-line hover:border-gold-line-strong text-[11px] text-muted hover:text-gold-deep transition-colors"
              >
                {chip}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={isTriggeringNextSteps || !instruction.trim()}
            onClick={() => {
              onTriggerNextSteps(
                buildAutoRouteNextStepPayload({
                  instruction,
                  saveBeforeRun: isWaiting,
                  executionMode,
                }),
              );
              setInstruction('');
            }}
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-gold-tint text-gold-deep border border-gold-line-strong disabled:opacity-40 text-xs font-semibold transition-colors"
          >
            {executionMode === 'nightly' ? (
              <Moon className="w-3.5 h-3.5" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {executionMode === 'nightly'
              ? '지침 자동 라우팅 새벽 예약'
              : '지침으로 적절한 워크플로 자동 실행'}
          </button>
        </div>
      </div>

      {nextSteps.length === 1 && nextSteps[0] && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg border border-gold-line bg-gold-tint/40">
          <div className="min-w-0">
            <div className="text-sm font-bold text-ink">{nextSteps[0].label}</div>
            {nextSteps[0].description && (
              <div className="text-xs text-muted mt-0.5">{nextSteps[0].description}</div>
            )}
          </div>
          <button
            type="button"
            disabled={isTriggeringNextSteps}
            onClick={() => {
              onTriggerNextSteps({
                action_ids: [nextSteps[0].id],
                inputs: buildInstructionInputs(instruction),
                save_before_run: isWaiting,
                execution_mode: executionMode,
              });
              setInstruction('');
            }}
            className={`shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg disabled:opacity-50 text-sm font-semibold transition-colors ${
              executionMode === 'nightly'
                ? 'bg-gold-deep hover:bg-ink text-white'
                : isWaiting
                  ? BUTTON_SECONDARY
                  : BUTTON_PRIMARY
            }`}
          >
            {executionMode === 'nightly' ? (
              <Moon className="w-4 h-4" />
            ) : (
              <Play className="w-4 h-4" />
            )}
            {executionMode === 'nightly'
              ? '새벽작업 예약'
              : instruction.trim()
                ? '지침 포함 실행'
                : '다음 단계 실행'}
          </button>
        </div>
      )}

      {nextSteps.length > 1 && (
        <div className="space-y-3">
          <div className="space-y-2">
            {nextSteps.map((step) => {
              const selected = selectedStepIds.includes(step.id);
              return (
                <div
                  key={step.id}
                  className={`flex items-start justify-between gap-3 p-3.5 rounded-lg border transition-colors ${
                    selected
                      ? 'border-gold bg-gold-tint/60'
                      : 'border-line bg-cream/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleStep(step.id)}
                    className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                  >
                    <span
                      className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                        selected
                          ? 'bg-ink border-ink text-white'
                          : 'border-line-soft bg-white'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink">
                        {step.label}
                      </span>
                      {step.description && (
                        <span className="block text-xs text-muted mt-0.5 line-clamp-2">
                          {step.description}
                        </span>
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isTriggeringNextSteps}
                    onClick={() => {
                      onTriggerNextSteps({
                        action_ids: [step.id],
                        inputs: buildInstructionInputs(instruction),
                        save_before_run: isWaiting,
                        execution_mode: executionMode,
                      });
                      setInstruction('');
                    }}
                    className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-gold-tint text-gold-deep border border-gold-line-strong disabled:opacity-50 text-xs font-semibold transition-colors"
                  >
                    {executionMode === 'nightly' ? '예약' : '실행'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          {selectedStepIds.length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={isTriggeringNextSteps}
                onClick={() => {
                  onTriggerNextSteps({
                    action_ids: selectedStepIds,
                    inputs: buildInstructionInputs(instruction),
                    save_before_run: isWaiting,
                    execution_mode: executionMode,
                  });
                  setSelectedStepIds([]);
                  setInstruction('');
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg disabled:opacity-50 text-xs font-semibold transition-colors ${
                  executionMode === 'nightly'
                    ? 'bg-gold-deep hover:bg-ink text-white'
                    : isWaiting
                      ? BUTTON_SECONDARY
                      : BUTTON_PRIMARY
                }`}
              >
                {executionMode === 'nightly' ? (
                  <Moon className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                {executionMode === 'nightly'
                  ? `선택한 ${selectedStepIds.length}개 단계 새벽 예약`
                  : `선택한 ${selectedStepIds.length}개 단계 일괄 실행`}
              </button>
            </div>
          )}
        </div>
      )}

      <details className="group pt-3 border-t border-soft">
        <summary className="cursor-pointer list-none flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-charcoal transition-colors [&::-webkit-details-marker]:hidden">
          <ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180" />
          직접 n8n Webhook URL로 다음 단계 실행
        </summary>
        <div className="mt-3 flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={customLabel}
            onChange={(e) => setCustomLabel(e.target.value)}
            placeholder="단계 이름 (예: 노션 발행)"
            className="sm:w-44 rounded-lg border border-line-soft px-3 py-2 text-xs focus:border-gold focus:outline-none"
          />
          <input
            type="text"
            value={customWebhook}
            onChange={(e) => setCustomWebhook(e.target.value)}
            placeholder="/webhook/my-next-step 또는 전체 URL"
            className="flex-1 rounded-lg border border-line-soft px-3 py-2 text-xs font-mono focus:border-gold focus:outline-none"
          />
          <button
            type="button"
            disabled={isTriggeringNextSteps || !customWebhook.trim()}
            onClick={() => {
              onTriggerNextSteps({
                label: customLabel.trim() || '다음 단계',
                webhook_url: customWebhook.trim(),
                inputs: buildInstructionInputs(instruction),
                save_before_run: isWaiting,
                execution_mode: executionMode,
              });
              setCustomWebhook('');
              setCustomLabel('');
              setInstruction('');
            }}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-gold-tint text-gold-deep border border-gold-line-strong disabled:opacity-40 text-xs font-semibold"
          >
            {executionMode === 'nightly' ? (
              <Moon className="w-3.5 h-3.5" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            {executionMode === 'nightly' ? '새벽 예약' : '실행'}
          </button>
        </div>
      </details>
    </div>
  );
}

import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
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
  /** 다음 단계 실행으로 만들어진 파생 작업이 아직 진행 중인지. */
  isNextStepRunning: boolean;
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
  isNextStepRunning,
  onDecision,
  onDiscardJob,
  onOpenNextSteps,
}: DecisionPanelProps) {
  const isWaiting = jobStatus === 'waiting_review' && Boolean(pendingCheckpoint);
  const isQueued = jobStatus === 'queued';
  const isRunning = jobStatus === 'running';
  const isDiscarded = jobStatus === 'discarded';
  const isFailed = jobStatus === 'failed';
  const canRunNextSteps = isWaiting || jobStatus === 'completed';
  const busy = isSubmittingDecision || isDiscarding;
  // 이미 실행된 다음 단계가 끝나기 전까지는 재실행 불가: 버튼은 사라지지 않고 '진행 중'으로 둔다.
  const nextStepDisabled = busy || isNextStepRunning;

  // 액션 버튼은 항상 한 줄: 폭이 좁아지면 라벨만 잘라낸다 (flex-1 로 균등 배분, 넓은 화면에선 과하게 늘리지 않음)
  const pillBase =
    'inline-flex min-w-0 max-w-[220px] flex-1 items-center justify-center gap-1.5 h-11 px-3 rounded-full text-sm font-semibold overflow-hidden transition-colors disabled:cursor-not-allowed';
  // 배경은 딥 톤으로 눌러 쓰고 텍스트 대비를 확보한다 (네온 솔리드 + 흰 텍스트는 가독성이 낮다)
  const pillNext = `${pillBase} bg-gold-line-strong text-ink hover:bg-gold disabled:opacity-40`;
  const pillDiscard = `${pillBase} bg-clay-line text-white hover:bg-clay disabled:opacity-40`;
  const pillSave = `${pillBase} bg-olive-deep text-ink hover:bg-olive shadow-xs disabled:opacity-40`;
  const pillDone = `${pillBase} bg-olive/25 text-white/70`;
  const pillQueued = `${pillBase} bg-gold/25 text-gold/80`;
  const pillNextDim = `${pillBase} bg-gold-deep/25 text-gold/80`;
  const pillDead = `${pillBase} bg-white/[0.06] text-paper/40`;

  return (
    // 하단 플로팅 액션 바: 하단 메뉴(--bottom-nav-h) 바로 위에 붙고, 상태와 무관하게 항상 렌더링된다.
    <div className="fixed inset-x-0 bottom-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom))] z-40 flex h-[var(--action-bar-h)] items-center border-t border-white/10 bg-ink/95 backdrop-blur">
      <div className="max-w-5xl mx-auto w-full px-4">
        {hasArtifactEdited && (
          // 배지는 바 밖에 띄운다: 바 높이가 늘면 위쪽에 붙은 토스트와 겹친다.
          <div className="absolute inset-x-0 bottom-full flex justify-end px-4 pb-1.5">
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
          ) : isRunning ? (
            <button type="button" disabled className={pillQueued}>
              <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
              <span className="truncate">n8n 실행 중</span>
            </button>
          ) : /* 종단 상태(discarded/failed)는 아래 종단 상태 블록에서 비활성 버튼으로 렌더링 */ isDiscarded ||
            isFailed ? null : (
            <>
              <button
                type="button"
                disabled={!canRunNextSteps || nextStepDisabled}
                onClick={onOpenNextSteps}
                className={canRunNextSteps && !isNextStepRunning ? pillNext : pillNextDim}
              >
                {isNextStepRunning ? (
                  <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                ) : (
                  <ChevronRight className="w-4 h-4 shrink-0" />
                )}
                <span className="truncate">
                  {isNextStepRunning ? '단계 실행 중' : '다음 단계'}
                </span>
              </button>

              <button
                type="button"
                disabled={busy}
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
                  disabled={busy || !pendingCheckpoint?.available_actions.includes('approve')}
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
              ) : jobStatus === 'completed' ? (
                <button type="button" disabled className={pillDone}>
                  <Bookmark className="w-4 h-4 shrink-0 fill-current" />
                  <span className="truncate">저장됨</span>
                </button>
              ) : (
                <button type="button" disabled className={pillDead}>
                  <Clock className="w-4 h-4 shrink-0" />
                  <span className="truncate">검토 대기 중</span>
                </button>
              )}
            </>
          )}

          {(isDiscarded || isFailed) && (
            <>
              <button type="button" disabled className={pillNextDim}>
                <ChevronRight className="w-4 h-4 shrink-0" />
                <span className="truncate">다음 단계</span>
              </button>
              <button type="button" disabled className={pillDead}>
                {isDiscarded ? (
                  <Trash2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span className="truncate">{isDiscarded ? '버려짐' : '실패함'}</span>
              </button>
              <button type="button" disabled className={pillDead}>
                <Bookmark className="w-4 h-4 shrink-0" />
                <span className="truncate">미저장</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

interface NextStepsPanelProps {
  nextSteps: NextStepAction[];
  isWaiting: boolean;
  isTriggeringNextSteps: boolean;
  /** 이미 실행된 다음 단계가 진행 중이면 재실행을 막는다. */
  isNextStepRunning: boolean;
  onTriggerNextSteps: (payload: TriggerNextStepsInput) => void;
}

export function NextStepsPanel({
  nextSteps,
  isWaiting,
  isTriggeringNextSteps,
  isNextStepRunning,
  onTriggerNextSteps,
}: NextStepsPanelProps) {
  const [selectedStepIds, setSelectedStepIds] = useState<string[]>([]);
  const [instruction, setInstruction] = useState('');
  const [executionMode, setExecutionMode] = useState<ExecutionMode>('immediate');
  const [customWebhook, setCustomWebhook] = useState('');
  const [customLabel, setCustomLabel] = useState('');
  const triggerDisabled = isTriggeringNextSteps || isNextStepRunning;

  const toggleStep = (id: string) => {
    setSelectedStepIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  return (
    <div className="space-y-4">
      {isNextStepRunning && (
        <div className="px-3.5 py-2.5 rounded-lg bg-gold-tint border border-gold-line text-xs text-body flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-gold-deep" />
          이미 실행된 다음 단계가 진행 중입니다. 완료된 뒤에 다시 실행할 수 있습니다.
        </div>
      )}

      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-soft/70 border border-line">
        <button
          type="button"
          onClick={() => setExecutionMode('immediate')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
            executionMode === 'immediate'
              ? 'bg-gold text-ink'
              : 'text-muted hover:text-paper'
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
              ? 'bg-gold text-ink'
              : 'text-muted hover:text-paper'
          }`}
        >
          <Moon className="w-3.5 h-3.5" />
          새벽작업 예약 (03:00)
        </button>
      </div>

      <div className="rounded-lg border border-line bg-cream/70 p-3.5 space-y-2.5">
        <label className="text-xs font-semibold text-paper">
          실행 지침 (프롬프트 · 선택 입력)
        </label>
        <textarea
          rows={2}
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="예: 이 트렌드를 봉프로 말투로 3분 방송 대본으로 재구성해줘 / 또리 버전 춤 챌린지 제작안 만들어줘"
          className="w-full rounded-lg border border-line-soft bg-charcoal px-3 py-2 text-xs text-paper placeholder:text-faint focus:border-gold focus:outline-none"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_INSTRUCTION_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setInstruction(chip)}
                className="px-2 py-1 rounded-md bg-charcoal hover:bg-gold-tint border border-line hover:border-gold-line-strong text-[11px] text-muted hover:text-gold-deep transition-colors"
              >
                {chip}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={triggerDisabled || !instruction.trim()}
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
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-charcoal hover:bg-gold-tint text-gold-deep border border-gold-line-strong disabled:opacity-40 text-xs font-semibold transition-colors"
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
            <div className="text-sm font-bold text-paper">{nextSteps[0].label}</div>
            {nextSteps[0].description && (
              <div className="text-xs text-muted mt-0.5">{nextSteps[0].description}</div>
            )}
          </div>
          <button
            type="button"
            disabled={triggerDisabled}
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
                ? 'bg-gold hover:bg-gold-line-strong text-paper'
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
                          ? 'bg-gold border-gold text-paper'
                          : 'border-line-soft bg-charcoal'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-paper">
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
                    disabled={triggerDisabled}
                    onClick={() => {
                      onTriggerNextSteps({
                        action_ids: [step.id],
                        inputs: buildInstructionInputs(instruction),
                        save_before_run: isWaiting,
                        execution_mode: executionMode,
                      });
                      setInstruction('');
                    }}
                    className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-charcoal hover:bg-gold-tint text-gold-deep border border-gold-line-strong disabled:opacity-50 text-xs font-semibold transition-colors"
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
                disabled={triggerDisabled}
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
                    ? 'bg-gold hover:bg-gold-line-strong text-paper'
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
        <summary className="cursor-pointer list-none flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-paper transition-colors [&::-webkit-details-marker]:hidden">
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
            disabled={triggerDisabled || !customWebhook.trim()}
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
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-charcoal hover:bg-gold-tint text-gold-deep border border-gold-line-strong disabled:opacity-40 text-xs font-semibold"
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

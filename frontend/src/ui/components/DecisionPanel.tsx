import { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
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
  nextSteps: NextStepAction[];
  isTriggeringNextSteps: boolean;
  onTriggerNextSteps: (payload: TriggerNextStepsInput) => void;
}

export function DecisionPanel({
  jobStatus,
  pendingCheckpoint,
  hasArtifactEdited,
  isSubmittingDecision,
  isDiscarding,
  onDecision,
  onDiscardJob,
  nextSteps,
  isTriggeringNextSteps,
  onTriggerNextSteps,
}: DecisionPanelProps) {
  const [selectedStepIds, setSelectedStepIds] = useState<string[]>([]);
  const [instruction, setInstruction] = useState('');
  const [executionMode, setExecutionMode] = useState<ExecutionMode>('immediate');
  const [customWebhook, setCustomWebhook] = useState('');
  const [customLabel, setCustomLabel] = useState('');

  const isWaiting = jobStatus === 'waiting_review' && Boolean(pendingCheckpoint);
  const isQueued = jobStatus === 'queued';
  const canRunNextSteps = isWaiting || jobStatus === 'completed';

  const toggleStep = (id: string) => {
    setSelectedStepIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  if (!isWaiting && !isQueued && jobStatus !== 'completed') {
    return null;
  }

  return (
    <div className="space-y-4">
      {isQueued && (
        <div className="bg-white rounded-lg border border-gold-line border-l-4 border-l-gold-deep p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-deep">
              <Moon className="w-3.5 h-3.5" />
              Nightly Queue · 새벽작업 예약됨
            </div>
            <p className="text-xs text-muted mt-1">
              매일 01:00 새벽 배치 시작 시 기본 작업보다 먼저 순차 실행됩니다.
            </p>
          </div>
          <button
            type="button"
            disabled={isDiscarding}
            onClick={() => {
              if (window.confirm('이 새벽작업 예약을 취소하시겠습니까?')) {
                onDiscardJob();
              }
            }}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-clay-tint disabled:opacity-50 text-clay border border-clay-line text-xs font-semibold transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            예약 취소
          </button>
        </div>
      )}
      {isWaiting && pendingCheckpoint && (
        <div className="bg-white rounded-lg border border-line border-l-4 border-l-gold p-4 sm:p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-deep">
                Review · 검토 대기
              </div>
              <h3 className="text-base font-bold text-ink mt-1 truncate">
                {pendingCheckpoint.step_name}
              </h3>
              <p className="text-xs text-muted mt-0.5">
                저장할지, 버릴지, 또는 연결된 다음 단계를 실행할지 선택하세요.
              </p>
            </div>
            {hasArtifactEdited && (
              <span className="px-2.5 py-1 rounded-full bg-gold-tint text-gold-deep text-[11px] font-semibold border border-gold-line shrink-0">
                수정본 반영됨
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5">
            {pendingCheckpoint.available_actions.includes('approve') && (
              <button
                type="button"
                disabled={isSubmittingDecision || isTriggeringNextSteps}
                onClick={() => onDecision('approve')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-olive hover:bg-olive-deep disabled:opacity-50 text-white text-sm font-semibold shadow-xs transition-colors"
              >
                <Bookmark className="w-4 h-4" />
                저장하기
              </button>
            )}

            {pendingCheckpoint.available_actions.includes('discard') && (
              <button
                type="button"
                disabled={isSubmittingDecision || isTriggeringNextSteps}
                onClick={() => {
                  if (window.confirm('이 컨텐츠를 버리시겠습니까?')) {
                    onDecision('discard');
                  }
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white hover:bg-clay-tint disabled:opacity-50 text-clay border border-clay-line text-sm font-semibold transition-colors sm:ml-auto"
              >
                <Trash2 className="w-4 h-4" />
                버리기
              </button>
            )}
          </div>
        </div>
      )}

      {canRunNextSteps && (
        <div className="bg-white rounded-lg border border-line shadow-xs p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-deep">
                Next · 다음 단계 실행
              </div>
              <p className="text-xs text-muted mt-1">
                {nextSteps.length > 1
                  ? '연결된 여러 다음 단계 중 실행할 단계를 선택(단일 또는 복수)해 실행할 수 있습니다.'
                  : '현재 컨텐츠를 입력으로 다음 n8n 단계를 실행할 수 있습니다.'}
              </p>
            </div>

            {jobStatus === 'completed' && (
              <button
                type="button"
                disabled={isDiscarding}
                onClick={() => {
                  if (window.confirm('저장된 컨텐츠를 버리시겠습니까?')) {
                    onDiscardJob();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-clay-tint disabled:opacity-50 text-clay border border-clay-line text-xs font-semibold transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                버리기
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-soft/60 p-2">
            <div className="inline-flex items-center gap-1 p-0.5 rounded-md bg-white border border-line">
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
            <span className="text-[11px] text-muted px-1">
              {executionMode === 'nightly'
                ? '01:00 새벽 배치 시작 시 예약 작업부터 최우선 실행됩니다.'
                : '지금 바로 n8n 워크플로를 실행합니다.'}
            </span>
          </div>

          <div className="rounded-lg border border-line bg-cream/70 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-charcoal">
                실행 지침 (프롬프트 · 선택 입력)
              </label>
              <span className="text-[11px] text-faint">
                선택한 워크플로 또는 자동 라우터의 inputs.instruction으로 전달
              </span>
            </div>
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
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
      )}
    </div>
  );
}

import { useState } from 'react';
import { ArrowRight, Bookmark, Check, Play, Send, Sparkles, Trash2 } from 'lucide-react';
import type { TriggerNextStepsInput } from '../../application/ports/gateways.ts';
import {
  buildAutoRouteNextStepPayload,
  buildInstructionInputs,
  type Checkpoint,
  type DecisionAction,
  type JobStatus,
  type NextStepAction,
} from '../../domain/entities/job.ts';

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
  const [customWebhook, setCustomWebhook] = useState('');
  const [customLabel, setCustomLabel] = useState('');

  const isWaiting = jobStatus === 'waiting_review' && Boolean(pendingCheckpoint);
  const canRunNextSteps = isWaiting || jobStatus === 'completed';

  const toggleStep = (id: string) => {
    setSelectedStepIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  if (!isWaiting && jobStatus !== 'completed') {
    return null;
  }

  return (
    <div className="space-y-4">
      {isWaiting && pendingCheckpoint && (
        <div className="bg-white rounded-xl border-2 border-amber-300 shadow-sm p-4 sm:p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-amber-700">
                피드 검토 대기
              </div>
              <h3 className="text-base font-bold text-slate-900 mt-0.5">
                {pendingCheckpoint.step_name}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                이 컨텐츠를 저장할지, 버릴지, 또는 연결된 다음 단계를 실행할지 선택하세요.
              </p>
            </div>
            {hasArtifactEdited && (
              <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-medium border border-indigo-200 shrink-0">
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
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold shadow-xs transition-colors"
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
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white hover:bg-rose-50 disabled:opacity-50 text-rose-700 border border-rose-300 text-sm font-semibold transition-colors sm:ml-auto"
              >
                <Trash2 className="w-4 h-4" />
                버리기
              </button>
            )}
          </div>
        </div>
      )}

      {canRunNextSteps && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                다음 단계 실행
              </div>
              <p className="text-xs text-slate-500 mt-1">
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 disabled:opacity-50 text-rose-700 border border-rose-200 text-xs font-semibold transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                버리기
              </button>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-800">
                실행 지침 (프롬프트 · 선택 입력)
              </label>
              <span className="text-[11px] text-slate-400">
                선택한 워크플로 또는 자동 라우터의 inputs.instruction으로 전달
              </span>
            </div>
            <textarea
              rows={2}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="예: 이 트렌드를 봉프로 말투로 3분 방송 대본으로 재구성해줘 / 또리 버전 춤 챌린지 제작안 만들어줘"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {QUICK_INSTRUCTION_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setInstruction(chip)}
                    className="px-2 py-1 rounded-md bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 text-[11px] text-slate-600 hover:text-indigo-700 transition-colors"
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
                    }),
                  );
                  setInstruction('');
                }}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold shadow-xs transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                지침으로 적절한 워크플로 자동 실행
              </button>
            </div>
          </div>

          {nextSteps.length === 1 && nextSteps[0] && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-indigo-200 bg-indigo-50/40">
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900">{nextSteps[0].label}</div>
                {nextSteps[0].description && (
                  <div className="text-xs text-slate-600 mt-0.5">{nextSteps[0].description}</div>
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
                  });
                  setInstruction('');
                }}
                className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                <Play className="w-4 h-4" />
                {instruction.trim() ? '지침 포함 실행' : '다음 단계 실행'}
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
                      className={`flex items-start justify-between gap-3 p-3.5 rounded-xl border transition-colors ${
                        selected
                          ? 'border-indigo-400 bg-indigo-50/60'
                          : 'border-slate-200 bg-slate-50/70'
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
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {selected && <Check className="w-3 h-3" />}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-slate-900">
                            {step.label}
                          </span>
                          {step.description && (
                            <span className="block text-xs text-slate-500 mt-0.5 line-clamp-2">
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
                          });
                          setInstruction('');
                        }}
                        className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                      >
                        실행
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
                      });
                      setSelectedStepIds([]);
                      setInstruction('');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold shadow-xs transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    선택한 {selectedStepIds.length}개 단계 일괄 실행
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-slate-100">
            <div className="text-xs font-medium text-slate-600 mb-2">
              직접 n8n Webhook URL로 다음 단계 실행
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder="단계 이름 (예: 노션 발행)"
                className="sm:w-44 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="text"
                value={customWebhook}
                onChange={(e) => setCustomWebhook(e.target.value)}
                placeholder="/webhook/my-next-step 또는 전체 URL"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:border-indigo-500 focus:outline-none"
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
                  });
                  setCustomWebhook('');
                  setCustomLabel('');
                  setInstruction('');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold"
              >
                <Send className="w-3.5 h-3.5" />
                실행
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

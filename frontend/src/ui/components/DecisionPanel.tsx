import { useState } from 'react';
import { ArrowRight, CheckCircle2, RefreshCw, Send, Trash2 } from 'lucide-react';
import type { TriggerFollowUpInput } from '../../application/ports/gateways.ts';
import type { ArtifactPayload } from '../../domain/entities/artifact.ts';
import type { FollowUpActionDef } from '../../domain/entities/blueprint.ts';
import type { Checkpoint, DecisionAction, JobStatus } from '../../domain/entities/job.ts';

interface DecisionPanelProps {
  jobStatus: JobStatus;
  pendingCheckpoint?: Checkpoint;
  editedArtifact?: ArtifactPayload | null;
  hasArtifactEdited?: boolean;
  isSubmittingDecision: boolean;
  onDecision: (action: DecisionAction, feedback: string) => void;
  followUpActions: FollowUpActionDef[];
  isTriggeringFollowUp: boolean;
  onTriggerFollowUp: (payload: TriggerFollowUpInput) => void;
}

export function DecisionPanel({
  jobStatus,
  pendingCheckpoint,
  hasArtifactEdited,
  isSubmittingDecision,
  onDecision,
  followUpActions,
  isTriggeringFollowUp,
  onTriggerFollowUp,
}: DecisionPanelProps) {
  const [feedback, setFeedback] = useState('');
  const [customWebhook, setCustomWebhook] = useState('');
  const [customLabel, setCustomLabel] = useState('');

  if (jobStatus === 'waiting_review' && pendingCheckpoint) {
    const allowed = new Set(pendingCheckpoint.available_actions);
    return (
      <div className="bg-white rounded-xl border-2 border-amber-300 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-amber-700">
              Human-in-the-Loop 검토 대기
            </div>
            <h3 className="text-base font-bold text-slate-900 mt-0.5">
              {pendingCheckpoint.step_name}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              n8n Wait 노드가 일시 정지된 상태입니다. 아래 액션을 선택하면 워크플로가 즉시 재개됩니다.
            </p>
          </div>
          {hasArtifactEdited && (
            <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-medium border border-indigo-200">
              인라인 수정본 반영됨
            </span>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            검토 메모 / 재생성 피드백
          </label>
          <textarea
            rows={3}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="재생성 시 보완할 점이나 승인/폐기 사유를 입력하세요..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 pt-1">
          {allowed.has('approve') && (
            <button
              type="button"
              disabled={isSubmittingDecision}
              onClick={() => onDecision('approve', feedback)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold shadow-xs transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              승인하고 다음 단계 진행
            </button>
          )}

          {allowed.has('revise') && (
            <button
              type="button"
              disabled={isSubmittingDecision}
              onClick={() => onDecision('revise', feedback)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold shadow-xs transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              피드백 전달 후 재생성
            </button>
          )}

          {allowed.has('discard') && (
            <button
              type="button"
              disabled={isSubmittingDecision}
              onClick={() => {
                if (window.confirm('이 컨텐츠 작업을 폐기(버리기)하시겠습니까?')) {
                  onDecision('discard', feedback);
                }
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white hover:bg-rose-50 disabled:opacity-50 text-rose-700 border border-rose-300 text-sm font-semibold transition-colors sm:ml-auto"
            >
              <Trash2 className="w-4 h-4" />
              버리기 (폐기)
            </button>
          )}
        </div>
      </div>
    );
  }

  if (jobStatus === 'completed') {
    return (
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
            후속 작업 실행 (Follow-up Workflows)
          </div>
          <p className="text-xs text-slate-500 mt-1">
            확정된 산출물을 입력으로 다른 n8n 워크플로(SNS 변환, 블로그 발행, 썸네일 생성 등)를 실행할 수 있습니다.
          </p>
        </div>

        {followUpActions.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {followUpActions.map((act) => (
              <div
                key={act.id}
                className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-slate-200 bg-slate-50"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900">{act.label}</div>
                  {act.description && (
                    <div className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                      {act.description}
                    </div>
                  )}
                  <div className="text-[11px] font-mono text-slate-400 mt-1 truncate">
                    {act.webhook_url}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isTriggeringFollowUp}
                  onClick={() => onTriggerFollowUp({ action_id: act.id })}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                >
                  실행
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="pt-3 border-t border-slate-100">
          <div className="text-xs font-medium text-slate-600 mb-2">
            직접 Webhook URL로 일회성 후속 워크플로 실행
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="작업 라벨 (예: 노션 발행)"
              className="sm:w-44 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            />
            <input
              type="text"
              value={customWebhook}
              onChange={(e) => setCustomWebhook(e.target.value)}
              placeholder="/webhook/my-custom-followup 또는 전체 URL"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              disabled={isTriggeringFollowUp || !customWebhook.trim()}
              onClick={() => {
                onTriggerFollowUp({
                  label: customLabel.trim() || '커스텀 후속 작업',
                  webhook_url: customWebhook.trim(),
                });
                setCustomWebhook('');
                setCustomLabel('');
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold"
            >
              <Send className="w-3.5 h-3.5" />
              트리거
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}

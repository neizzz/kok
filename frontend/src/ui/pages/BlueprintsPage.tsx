import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Copy,
  ExternalLink,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Workflow,
} from 'lucide-react';
import type { Blueprint } from '../../domain/entities/blueprint.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';
import { BlueprintFormModal } from './BlueprintFormModal.tsx';
import { RunJobModal } from './RunJobModal.tsx';

export function BlueprintsPage() {
  const qc = useQueryClient();
  const { useCases } = useAppServices();
  const [editing, setEditing] = useState<Blueprint | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [runningBp, setRunningBp] = useState<Blueprint | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const { data: blueprints = [], isLoading } = useQuery({
    queryKey: ['blueprints'],
    queryFn: () => useCases.blueprints.list(),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => useCases.blueprints.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['blueprints'] }),
  });

  const cloneMut = useMutation({
    mutationFn: ({ id, name }: { id: string; name?: string }) =>
      useCases.blueprints.cloneWorkflow(id, name),
    onSuccess: (bp) => {
      qc.invalidateQueries({ queryKey: ['blueprints'] });
      setFeedbackMsg(
        `n8n 워크플로가 '${bp.n8n_workflow_name}'(ID: ${bp.n8n_workflow_id})로 복제·연결되었습니다. n8n 에디터에서 커스텀 후 활성화하세요.`,
      );
    },
    onError: (err: Error) => setFeedbackMsg(`워크플로 복제 실패: ${err.message}`),
  });

  const seedMut = useMutation({
    mutationFn: () => useCases.blueprints.seedStarter(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['blueprints'] });
      setFeedbackMsg('기본 스타터 Blueprint가 생성되었습니다.');
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">컨텐츠 워크플로 (Blueprints)</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            컨텐츠 유형마다 커스텀 n8n 워크플로, 입력 폼 스키마, 후속 작업(Follow-up)을 매핑해 관리합니다.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => seedMut.mutate()}
            disabled={seedMut.isPending}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-sm font-medium transition-colors"
          >
            <Sparkles className="w-4 h-4 text-indigo-600" />
            스타터 샘플 추가
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            새 컨텐츠 워크플로
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div className="px-4 py-3 rounded-lg bg-indigo-50 border border-indigo-200 text-sm text-indigo-900 flex items-center justify-between gap-4">
          <span>{feedbackMsg}</span>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="text-xs font-semibold text-indigo-700 hover:underline"
          >
            닫기
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="p-10 text-center text-sm text-slate-500">불러오는 중...</div>
      ) : blueprints.length === 0 ? (
        <div className="bg-white rounded-xl border border-dashed border-slate-300 p-12 text-center space-y-3">
          <Workflow className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="text-base font-semibold text-slate-800">등록된 컨텐츠 워크플로가 없습니다</div>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            상단의 &lsquo;스타터 샘플 추가&rsquo; 또는 &lsquo;새 컨텐츠 워크플로&rsquo; 버튼으로 n8n 워크플로를 연결하세요.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {blueprints.map((bp) => (
            <div
              key={bp.id}
              className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-block text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-600 mb-1.5">
                      {bp.category}
                    </span>
                    <h2 className="text-lg font-bold text-slate-900">{bp.name}</h2>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="편집"
                      onClick={() => setEditing(bp)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      title="삭제"
                      onClick={() => {
                        if (window.confirm(`'${bp.name}' 워크플로 설정을 삭제할까요?`)) {
                          deleteMut.mutate(bp.id);
                        }
                      }}
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {bp.description && (
                  <p className="text-sm text-slate-600 leading-relaxed">{bp.description}</p>
                )}

                <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span className="text-slate-500 shrink-0">Trigger Webhook</span>
                    <span className="font-mono text-slate-800 truncate">{bp.trigger_webhook_url}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <span className="text-slate-500 shrink-0">연결된 n8n 워크플로</span>
                    <span className="font-medium text-slate-800 truncate">
                      {bp.n8n_workflow_name || bp.n8n_workflow_id || '미연결 (Webhook 직접 호출)'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">입력 필드 / 후속 액션</span>
                    <span className="text-slate-700">
                      {bp.input_schema.length}개 필드 • {bp.follow_up_actions.length}개 후속 작업
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRunningBp(bp)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
                >
                  <Play className="w-3.5 h-3.5" />
                  컨텐츠 생성 실행
                </button>

                {bp.n8n_editor_url && (
                  <a
                    href={useCases.settings.resolveExternalUrl(bp.n8n_editor_url)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition-colors"
                  >
                    n8n에서 편집
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}

                {bp.n8n_workflow_id && (
                  <button
                    type="button"
                    disabled={cloneMut.isPending}
                    onClick={() => {
                      const customName = window.prompt(
                        '복제할 새 n8n 워크플로 이름을 입력하세요:',
                        `${bp.name} (Custom)`,
                      );
                      if (customName !== null) {
                        cloneMut.mutate({ id: bp.id, name: customName });
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-medium transition-colors sm:ml-auto"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    워크플로 복제
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {(showCreate || editing) && (
        <BlueprintFormModal
          initial={editing}
          onClose={() => {
            setShowCreate(false);
            setEditing(null);
          }}
        />
      )}

      {runningBp && (
        <RunJobModal blueprint={runningBp} onClose={() => setRunningBp(null)} />
      )}
    </div>
  );
}

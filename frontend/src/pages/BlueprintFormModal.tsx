import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, X } from 'lucide-react';
import { api } from '../api/client';
import type {
  Blueprint,
  BlueprintInput,
  FollowUpActionDef,
  InputFieldDef,
  InputFieldType,
} from '../types/domain';

interface BlueprintFormModalProps {
  initial: Blueprint | null;
  onClose: () => void;
}

export function BlueprintFormModal({ initial, onClose }: BlueprintFormModalProps) {
  const qc = useQueryClient();

  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState(initial?.category ?? 'blog');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [n8nWorkflowId, setN8nWorkflowId] = useState(initial?.n8n_workflow_id ?? '');
  const [n8nWorkflowName, setN8nWorkflowName] = useState(initial?.n8n_workflow_name ?? '');
  const [triggerWebhookUrl, setTriggerWebhookUrl] = useState(
    initial?.trigger_webhook_url ?? '/webhook/content-blog-hitl'
  );
  const [inputSchema, setInputSchema] = useState<InputFieldDef[]>(
    initial?.input_schema ?? [
      {
        key: 'topic',
        label: '컨텐츠 주제',
        type: 'text',
        required: true,
        placeholder: '예: n8n 자동화 사례',
        options: [],
      },
    ]
  );
  const [followUpActions, setFollowUpActions] = useState<FollowUpActionDef[]>(
    initial?.follow_up_actions ?? []
  );
  const [error, setError] = useState<string | null>(null);

  const { data: n8nWorkflows = [] } = useQuery({
    queryKey: ['n8n-workflows'],
    queryFn: api.listN8nWorkflows,
    retry: false,
    meta: { silentError: true },
  });

  const saveMut = useMutation({
    mutationFn: (payload: BlueprintInput) =>
      initial ? api.updateBlueprint(initial.id, payload) : api.createBlueprint(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['blueprints'] });
      onClose();
    },
    onError: (err: Error) => setError(err.message),
  });

  const handleWorkflowSelect = (wfId: string) => {
    setN8nWorkflowId(wfId);
    const found = n8nWorkflows.find((w) => w.id === wfId);
    if (found) {
      setN8nWorkflowName(found.name);
      if (found.webhook_paths.length > 0) {
        setTriggerWebhookUrl(`/webhook/${found.webhook_paths[0]}`);
      }
    } else {
      setN8nWorkflowName('');
    }
  };

  const addField = () => {
    setInputSchema([
      ...inputSchema,
      {
        key: `field_${inputSchema.length + 1}`,
        label: '새 입력 항목',
        type: 'text',
        required: false,
        placeholder: '',
        options: [],
      },
    ]);
  };

  const updateField = (idx: number, patch: Partial<InputFieldDef>) => {
    setInputSchema(inputSchema.map((f, i) => (i === idx ? { ...f, ...patch } : f)));
  };

  const addFollowUp = () => {
    setFollowUpActions([
      ...followUpActions,
      {
        id: `followup-${followUpActions.length + 1}`,
        label: '후속 워크플로',
        description: '',
        webhook_url: '/webhook/content-followup-sns',
      },
    ]);
  };

  const updateFollowUp = (idx: number, patch: Partial<FollowUpActionDef>) => {
    setFollowUpActions(followUpActions.map((a, i) => (i === idx ? { ...a, ...patch } : a)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    saveMut.mutate({
      name: name.trim(),
      category: category.trim() || 'general',
      description: description.trim(),
      n8n_workflow_id: n8nWorkflowId.trim() || null,
      n8n_workflow_name: n8nWorkflowName.trim() || null,
      trigger_webhook_url: triggerWebhookUrl.trim(),
      input_schema: inputSchema.filter((f) => f.key.trim()),
      follow_up_actions: followUpActions.filter((a) => a.webhook_url.trim()),
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            {initial ? '컨텐츠 워크플로 수정' : '새 컨텐츠 워크플로 등록'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">컨텐츠 유형 이름 *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예: 유튜브 쇼츠 대본 생성"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">카테고리</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="blog / sns / video"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">설명</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="이 컨텐츠 워크플로의 목적과 검토 단계를 적어주세요."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                n8n 워크플로 선택 (API 연동 시 자동 조회)
              </label>
              <select
                value={n8nWorkflowId}
                onChange={(e) => handleWorkflowSelect(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-indigo-500 focus:outline-none"
              >
                <option value="">직접 Webhook URL만 입력</option>
                {n8nWorkflows.map((wf) => (
                  <option key={wf.id} value={wf.id}>
                    {wf.name} {wf.active ? '(Active)' : '(Inactive)'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Trigger Webhook URL 또는 경로 *
              </label>
              <input
                type="text"
                required
                value={triggerWebhookUrl}
                onChange={(e) => setTriggerWebhookUrl(e.target.value)}
                placeholder="/webhook/content-blog-hitl"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Dynamic Input Schema */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                실행 입력 폼 스키마
              </label>
              <button
                type="button"
                onClick={addField}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
              >
                <Plus className="w-3.5 h-3.5" />
                필드 추가
              </button>
            </div>
            <div className="space-y-2.5">
              {inputSchema.map((field, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-lg border border-slate-200 bg-slate-50/70"
                >
                  <input
                    type="text"
                    value={field.key}
                    onChange={(e) => updateField(idx, { key: e.target.value })}
                    placeholder="key"
                    className="col-span-3 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={field.label}
                    onChange={(e) => updateField(idx, { label: e.target.value })}
                    placeholder="라벨"
                    className="col-span-4 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  />
                  <select
                    value={field.type}
                    onChange={(e) => updateField(idx, { type: e.target.value as InputFieldType })}
                    className="col-span-3 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="text">Text</option>
                    <option value="textarea">Textarea</option>
                    <option value="select">Select</option>
                    <option value="number">Number</option>
                    <option value="tags">Tags</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setInputSchema(inputSchema.filter((_, i) => i !== idx))}
                    className="col-span-2 flex justify-center text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  {field.type === 'select' && (
                    <input
                      type="text"
                      value={field.options.join(', ')}
                      onChange={(e) =>
                        updateField(idx, {
                          options: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="선택 옵션 (쉼표로 구분)"
                      className="col-span-12 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Follow-up Actions */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                후속 워크플로 액션 (승인/완료 후 실행)
              </label>
              <button
                type="button"
                onClick={addFollowUp}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
              >
                <Plus className="w-3.5 h-3.5" />
                후속 액션 추가
              </button>
            </div>
            <div className="space-y-2.5">
              {followUpActions.map((act, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-lg border border-slate-200 bg-slate-50/70"
                >
                  <input
                    type="text"
                    value={act.label}
                    onChange={(e) => updateFollowUp(idx, { label: e.target.value })}
                    placeholder="액션명 (예: SNS 요약)"
                    className="col-span-4 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={act.webhook_url}
                    onChange={(e) => updateFollowUp(idx, { webhook_url: e.target.value })}
                    placeholder="/webhook/followup-..."
                    className="col-span-7 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setFollowUpActions(followUpActions.filter((_, i) => i !== idx))}
                    className="col-span-1 flex justify-center text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={saveMut.isPending}
              className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold"
            >
              {saveMut.isPending ? '저장 중...' : '저장'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

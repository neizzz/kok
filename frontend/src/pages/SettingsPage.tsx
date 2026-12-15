import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Plug,
  Save,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import type { ImportTemplatesResult, N8nTestResult, RuntimeSettings } from '../types/domain';

export function SettingsPage() {
  const qc = useQueryClient();
  const { data: settings, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: api.getSettings,
  });

  const [form, setForm] = useState<RuntimeSettings>({
    n8n_base_url: 'http://n8n:5678',
    n8n_public_url: 'http://localhost:24300',
    n8n_api_key: '',
    webhook_secret: '',
    callback_base_url: 'http://backend:8000',
  });

  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<N8nTestResult | null>(null);
  const [importResult, setImportResult] = useState<ImportTemplatesResult | null>(null);

  useEffect(() => {
    if (settings) {
      setForm(settings);
    }
  }, [settings]);

  const { data: n8nWorkflows = [], refetch: refetchWorkflows } = useQuery({
    queryKey: ['n8n-workflows'],
    queryFn: api.listN8nWorkflows,
    retry: false,
  });

  const saveMut = useMutation({
    mutationFn: () => api.updateSettings(form),
    onSuccess: (updated) => {
      qc.setQueryData(['settings'], updated);
      setSaveMessage('설정이 MongoDB에 저장되었습니다.');
      refetchWorkflows();
    },
    onError: (err: Error) => setSaveMessage(`저장 실패: ${err.message}`),
  });

  const testMut = useMutation({
    mutationFn: api.testN8n,
    onSuccess: (res) => {
      setTestResult(res);
      if (res.ok) refetchWorkflows();
    },
  });

  const importMut = useMutation({
    mutationFn: api.importStarterTemplates,
    onSuccess: (res) => {
      setImportResult(res);
      qc.invalidateQueries({ queryKey: ['blueprints'] });
      refetchWorkflows();
    },
    onError: (err: Error) => setSaveMessage(`템플릿 임포트 실패: ${err.message}`),
  });

  if (isLoading) {
    return <div className="p-10 text-center text-sm text-slate-500">설정을 불러오는 중...</div>;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">n8n 연동 설정</h1>
        <p className="text-sm text-slate-500 mt-1">
          로컬 Docker Compose n8n 또는 외부 셀프호스트 n8n 인스턴스 연결 정보를 관리합니다.
        </p>
      </div>

      {saveMessage && (
        <div className="px-4 py-3 rounded-lg bg-indigo-50 border border-indigo-200 text-sm text-indigo-900">
          {saveMessage}
        </div>
      )}

      {/* Connection Form */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              n8n Base URL (백엔드 → n8n 통신용)
            </label>
            <input
              type="text"
              value={form.n8n_base_url}
              onChange={(e) => setForm({ ...form, n8n_base_url: e.target.value })}
              placeholder="http://n8n:5678 또는 https://n8n.mydomain.com"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Docker Compose 내부에서는 <code>http://n8n:5678</code>, 외부 n8n은 외부 주소를 입력하세요.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              n8n Public URL (브라우저 에디터 링크용)
            </label>
            <input
              type="text"
              value={form.n8n_public_url}
              onChange={(e) => setForm({ ...form, n8n_public_url: e.target.value })}
              placeholder="http://localhost:24300"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              n8n Public REST API Key (n8n Settings → n8n API에서 발급)
            </label>
            <input
              type="password"
              value={form.n8n_api_key}
              onChange={(e) => setForm({ ...form, n8n_api_key: e.target.value })}
              placeholder="n8n_api_..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Callback Base URL (n8n → 백엔드 콜백용)
            </label>
            <input
              type="text"
              value={form.callback_base_url}
              onChange={(e) => setForm({ ...form, callback_base_url: e.target.value })}
              placeholder="http://backend:8000"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Webhook Callback Secret (X-Webhook-Secret)
            </label>
            <input
              type="text"
              value={form.webhook_secret}
              onChange={(e) => setForm({ ...form, webhook_secret: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={saveMut.isPending}
            onClick={() => saveMut.mutate()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold"
          >
            <Save className="w-4 h-4" />
            설정 저장
          </button>

          <button
            type="button"
            disabled={testMut.isPending}
            onClick={() => testMut.mutate()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-sm font-medium"
          >
            <Plug className="w-4 h-4" />
            n8n 연결 테스트
          </button>

          <button
            type="button"
            disabled={importMut.isPending}
            onClick={() => importMut.mutate()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold ml-auto"
          >
            <Download className="w-4 h-4" />
            스타터 워크플로 n8n 자동 임포트
          </button>
        </div>

        {testResult && (
          <div
            className={`p-3.5 rounded-lg border text-sm flex items-center gap-2 ${
              testResult.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0" />
            )}
            <span>
              {testResult.message}
              {testResult.workflow_count !== null &&
                testResult.workflow_count !== undefined &&
                ` (워크플로 ${testResult.workflow_count}개 감지)`}
            </span>
          </div>
        )}

        {importResult && (
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-xs">
            <div className="font-bold text-slate-800">
              임포트 결과 (생성된 기본 Blueprint: {importResult.seeded_blueprints}건)
            </div>
            {importResult.imported.map((item) => (
              <div key={item.filename} className="flex items-center justify-between gap-2">
                <span>
                  <span className="font-semibold">{item.workflow_name}</span> ({item.status})
                </span>
                {item.editor_url && (
                  <a
                    href={item.editor_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                  >
                    n8n에서 활성화하기
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Connected Workflows List */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">
            연결된 n8n 워크플로 목록 ({n8nWorkflows.length})
          </h2>
          <button
            type="button"
            onClick={() => refetchWorkflows()}
            className="text-xs font-medium text-indigo-600 hover:underline"
          >
            새로고침
          </button>
        </div>
        {n8nWorkflows.length === 0 ? (
          <p className="text-xs text-slate-500">
            API Key를 저장하고 연결 테스트가 성공하면 n8n 워크플로 목록이 여기에 표시됩니다.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {n8nWorkflows.map((wf) => (
              <div key={wf.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="font-semibold text-slate-900 flex items-center gap-2">
                    <span>{wf.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] ${
                        wf.active
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {wf.active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  {wf.webhook_paths.length > 0 && (
                    <div className="font-mono text-slate-500 mt-0.5">
                      Webhook: /webhook/{wf.webhook_paths.join(', /webhook/')}
                    </div>
                  )}
                </div>
                <a
                  href={wf.editor_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-indigo-600 hover:underline shrink-0"
                >
                  편집
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

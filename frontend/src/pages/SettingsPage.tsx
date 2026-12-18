import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Plug,
  Power,
  Save,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import { resolveBrowserUrl } from '../lib/externalUrl';
import { toast } from '../lib/toast';
import type { ImportTemplatesResult, N8nTestResult } from '../types/domain';

export function SettingsPage() {
  const qc = useQueryClient();
  const { data: settings, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: api.getSettings,
  });

  const [n8nApiKey, setN8nApiKey] = useState('');
  const [n8nPublicUrl, setN8nPublicUrl] = useState('http://localhost:24300');
  const [testResult, setTestResult] = useState<N8nTestResult | null>(null);
  const [importResult, setImportResult] = useState<ImportTemplatesResult | null>(null);

  useEffect(() => {
    if (settings) {
      setN8nApiKey(settings.n8n_api_key);
      setN8nPublicUrl(settings.n8n_public_url);
    }
  }, [settings]);

  const { data: n8nWorkflows = [], refetch: refetchWorkflows } = useQuery({
    queryKey: ['n8n-workflows'],
    queryFn: api.listN8nWorkflows,
    enabled: Boolean(settings?.n8n_api_key),
    retry: false,
  });

  const saveMut = useMutation({
    mutationFn: () =>
      api.updateSettings({
        n8n_api_key: n8nApiKey.trim(),
        n8n_public_url: n8nPublicUrl.trim(),
      }),
    onSuccess: (updated) => {
      qc.setQueryData(['settings'], updated);
      toast.success('설정이 저장되었습니다.');
      if (updated.n8n_api_key) {
        refetchWorkflows();
      }
    },
  });

  const testMut = useMutation({
    mutationFn: api.testN8n,
    onSuccess: (res) => {
      setTestResult(res);
      if (res.ok) {
        toast.success(res.message);
        refetchWorkflows();
      } else {
        toast.error(res.message, { title: 'n8n 연결 실패' });
      }
    },
  });

  const importMut = useMutation({
    mutationFn: api.importStarterTemplates,
    onSuccess: (res) => {
      setImportResult(res);
      qc.invalidateQueries({ queryKey: ['blueprints'] });
      toast.success(`스타터 워크플로 ${res.imported.length}건을 임포트했습니다.`);
      refetchWorkflows();
    },
  });

  const toggleActiveMut = useMutation({
    mutationFn: ({ workflowId, active }: { workflowId: string; active: boolean }) =>
      active ? api.activateN8nWorkflow(workflowId) : api.deactivateN8nWorkflow(workflowId),
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ['n8n-workflows'] });
      toast.success(
        `'${updated.name}' 워크플로가 ${updated.active ? '활성화' : '비활성화'}되었습니다.`
      );
    },
  });

  const activeWorkflowIds = new Set(n8nWorkflows.filter((w) => w.active).map((w) => w.id));

  if (isLoading) {
    return <div className="p-10 text-center text-sm text-slate-500">설정을 불러오는 중...</div>;
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">n8n 연동 설정</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          n8n API Key와 브라우저에서 열릴 에디터 주소를 설정하고 워크플로 연결 상태를 확인합니다.
        </p>
      </div>

      {/* Essential Settings Form */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-6 space-y-5">
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              n8n API Key (n8n Settings → n8n API에서 발급)
            </label>
            <input
              type="password"
              value={n8nApiKey}
              onChange={(e) => setN8nApiKey(e.target.value)}
              placeholder="n8n_api_..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              n8n 에디터 주소 (Public URL)
            </label>
            <input
              type="text"
              value={n8nPublicUrl}
              onChange={(e) => setN8nPublicUrl(e.target.value)}
              placeholder="http://localhost:24300"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              &lsquo;n8n 에디터 열기&rsquo; 버튼에 사용됩니다. 모바일에서도 열려면 LAN IP 주소(예: <code>http://10.x.x.x:24300</code>)를 입력하세요.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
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
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold sm:ml-auto"
          >
            <Download className="w-4 h-4" />
            스타터 워크플로 자동 임포트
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
            {importResult.imported.map((item) => {
              const isActive = item.workflow_id ? activeWorkflowIds.has(item.workflow_id) : false;
              return (
                <div
                  key={item.filename}
                  className="flex flex-wrap items-center justify-between gap-2 py-1"
                >
                  <span className="min-w-0">
                    <span className="font-semibold">{item.workflow_name}</span> ({item.status})
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.workflow_id && (
                      <button
                        type="button"
                        disabled={toggleActiveMut.isPending || isActive}
                        onClick={() =>
                          toggleActiveMut.mutate({ workflowId: item.workflow_id!, active: true })
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                          isActive
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                            : 'bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white'
                        }`}
                      >
                        <Power className="w-3 h-3" />
                        {isActive ? '활성화됨' : '바로 활성화'}
                      </button>
                    )}
                    {item.editor_url && (
                      <a
                        href={resolveBrowserUrl(item.editor_url)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-slate-600 hover:text-indigo-600 hover:underline"
                      >
                        에디터
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="text-[11px] text-slate-400">
          내부 통신 주소(<code>N8N_BASE_URL</code>, <code>CALLBACK_BASE_URL</code>)와 웹훅 시크릿(<code>WEBHOOK_SECRET</code>)은 서버 <code>.env</code>에서 관리됩니다.
        </p>
      </div>

      {/* Connected Workflows List */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-6 space-y-3">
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
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 flex items-center gap-2 flex-wrap">
                    <span className="truncate">{wf.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] shrink-0 ${
                        wf.active
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {wf.active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  {wf.webhook_paths.length > 0 && (
                    <div className="font-mono text-slate-500 mt-0.5 truncate">
                      Webhook: /webhook/{wf.webhook_paths.join(', /webhook/')}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={toggleActiveMut.isPending}
                    onClick={() =>
                      toggleActiveMut.mutate({ workflowId: wf.id, active: !wf.active })
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors disabled:opacity-50 ${
                      wf.active
                        ? 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700'
                        : 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    <Power className="w-3 h-3" />
                    {wf.active ? '비활성화' : '활성화'}
                  </button>
                  <a
                    href={resolveBrowserUrl(wf.editor_url)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-indigo-600 hover:underline shrink-0"
                  >
                    편집
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

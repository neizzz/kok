import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, Plug, Save, XCircle } from 'lucide-react';
import type { N8nTestResult } from '../../domain/entities/settings.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';

export function SettingsPage() {
  const qc = useQueryClient();
  const { useCases } = useAppServices();

  const { data: settings, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: () => useCases.settings.get(),
  });

  const [n8nApiKey, setN8nApiKey] = useState('');
  const [n8nPublicUrl, setN8nPublicUrl] = useState('');
  const [testResult, setTestResult] = useState<N8nTestResult | null>(null);

  useEffect(() => {
    if (settings) {
      setN8nApiKey(settings.n8n_api_key);
      setN8nPublicUrl(settings.n8n_public_url);
    }
  }, [settings]);

  const saveMut = useMutation({
    mutationFn: () =>
      useCases.settings.save({
        n8nApiKey,
        n8nPublicUrl,
      }),
    onSuccess: (updated) => {
      qc.setQueryData(['settings'], updated);
    },
  });

  const testMut = useMutation({
    mutationFn: () => useCases.settings.testConnection(),
    onSuccess: (res) => {
      setTestResult(res);
    },
  });

  if (isLoading) {
    return <div className="p-10 text-center text-sm text-slate-500">설정을 불러오는 중...</div>;
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">n8n 연동 설정</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          외부 n8n 인스턴스의 API Key와 에디터 주소를 연결합니다. 워크플로 생성·예약·상세 관리는 n8n에서 직접 수행하세요.
        </p>
      </div>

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
              placeholder="https://n8n.example.com 또는 http://localhost:5678"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              &lsquo;n8n 에디터 열기&rsquo; 버튼에 사용됩니다. 외부 도메인(예: <code>https://n8n.example.com</code>) 또는 LAN IP 주소(예: <code>http://10.x.x.x:5678</code>)를 입력하세요.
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

          {n8nPublicUrl.trim() && (
            <a
              href={useCases.settings.resolveExternalUrl(n8nPublicUrl.trim())}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold sm:ml-auto"
            >
              n8n 에디터 열기
              <ExternalLink className="w-4 h-4" />
            </a>
          )}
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

        <p className="text-[11px] text-slate-400">
          내부 통신 주소(<code>N8N_BASE_URL</code>, <code>CALLBACK_BASE_URL</code>)와 웹훅 시크릿(<code>WEBHOOK_SECRET</code>)은 서버 <code>.env</code>에서 관리됩니다.
        </p>
      </div>
    </div>
  );
}

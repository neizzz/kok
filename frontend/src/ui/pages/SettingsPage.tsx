import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Info,
  Plug,
  RefreshCw,
  Save,
  Share,
  Smartphone,
  XCircle,
} from 'lucide-react';
import {
  formatBuildTime,
  formatVersionLabel,
  getDisplayModeLabel,
} from '../../domain/entities/appInfo.ts';
import type { N8nTestResult } from '../../domain/entities/settings.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';

export function SettingsPage() {
  const qc = useQueryClient();
  const { useCases, pwa, notifier } = useAppServices();

  const { data: settings, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: () => useCases.settings.get(),
  });

  const [n8nApiKey, setN8nApiKey] = useState('');
  const [n8nPublicUrl, setN8nPublicUrl] = useState('');
  const [testResult, setTestResult] = useState<N8nTestResult | null>(null);
  const [pwaState, setPwaState] = useState(() => pwa.getState());
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);

  const appInfo = pwa.getAppInfo();
  const versionLabel = formatVersionLabel(appInfo);
  const buildTimeLabel = formatBuildTime(appInfo.buildTime);

  useEffect(() => pwa.subscribe(setPwaState), [pwa]);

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

  const handleInstallPwa = async () => {
    const outcome = await pwa.promptInstall();
    if (outcome === 'accepted') {
      notifier.success('Kok Studio 앱 설치를 시작했습니다.');
    } else if (outcome === 'unavailable') {
      notifier.info('브라우저 메뉴에서 앱 설치 또는 홈 화면에 추가를 선택해 주세요.');
    }
  };

  const handleCheckUpdate = async () => {
    setIsCheckingUpdate(true);
    try {
      const outcome = await pwa.checkForUpdate();
      if (outcome === 'updated') {
        notifier.success('새 버전이 준비되었습니다. 적용 버튼을 눌러 업데이트하세요.');
      } else if (outcome === 'up-to-date') {
        notifier.info(`현재 최신 버전(${versionLabel})을 사용 중입니다.`);
      } else {
        notifier.info('현재 환경에서는 자동 업데이트 확인을 지원하지 않습니다.');
      }
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">설정</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          외부 n8n 연동 정보와 앱 설치·버전 정보를 관리합니다.
        </p>
      </div>

      <section className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-6 space-y-5">
        <div>
          <h2 className="text-base font-bold text-slate-900">n8n 연동 설정</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            외부 n8n 인스턴스의 API Key와 에디터 주소를 연결합니다. 워크플로 생성·예약·상세 관리는 n8n에서 직접 수행하세요.
          </p>
        </div>

        {isLoading ? (
          <div className="py-6 text-center text-sm text-slate-500">연동 설정을 불러오는 중...</div>
        ) : (
          <>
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
          </>
        )}
      </section>

      <section className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-indigo-600" />
              앱 정보 및 PWA 설치
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              기기에 앱으로 설치하면 브라우저 UI 없이 전체 화면으로 사용할 수 있습니다.
            </p>
          </div>
          <span className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 text-xs font-mono font-semibold">
            {versionLabel}
          </span>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg bg-slate-50 border border-slate-200/80 p-3.5 text-xs">
          <div>
            <dt className="text-slate-500">현재 버전</dt>
            <dd className="mt-0.5 font-mono font-semibold text-slate-900">{versionLabel}</dd>
          </div>
          <div>
            <dt className="text-slate-500">실행 모드</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">
              {getDisplayModeLabel(pwaState.displayMode)}
            </dd>
          </div>
          {buildTimeLabel && (
            <div className="sm:col-span-2">
              <dt className="text-slate-500">빌드 시각</dt>
              <dd className="mt-0.5 font-mono text-slate-700">{buildTimeLabel}</dd>
            </div>
          )}
        </dl>

        <div className="flex flex-wrap items-center gap-2.5">
          {pwaState.hasUpdate && (
            <button
              type="button"
              onClick={() => pwa.applyUpdate()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
            >
              <RefreshCw className="w-4 h-4" />
              새 버전 적용
            </button>
          )}

          {pwaState.isInstalled ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              앱으로 설치되어 전체 화면으로 실행 중
            </span>
          ) : pwaState.canInstall ? (
            <button
              type="button"
              onClick={() => void handleInstallPwa()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
            >
              <Download className="w-4 h-4" />
              앱으로 설치하기
            </button>
          ) : null}

          {pwaState.swSupported && (
            <button
              type="button"
              disabled={isCheckingUpdate}
              onClick={() => void handleCheckUpdate()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-medium disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
              업데이트 확인
            </button>
          )}
        </div>

        {!pwaState.isInstalled && !pwaState.canInstall && (
          <div className="rounded-lg bg-indigo-50/70 border border-indigo-200/80 p-3 text-xs text-indigo-900 flex items-start gap-2">
            {pwaState.isIos ? (
              <>
                <Share className="w-4 h-4 shrink-0 mt-0.5 text-indigo-600" />
                <p className="leading-relaxed">
                  <strong>iOS Safari 설치 방법:</strong> 하단의 <strong>공유</strong> 버튼을 누른 뒤{' '}
                  <strong>&lsquo;홈 화면에 추가&rsquo;</strong>를 선택하면 주소창 없는 전체 화면 앱으로 실행됩니다.
                </p>
              </>
            ) : (
              <>
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-indigo-600" />
                <p className="leading-relaxed">
                  브라우저 메뉴에서 <strong>&lsquo;앱 설치&rsquo;</strong> 또는{' '}
                  <strong>&lsquo;홈 화면에 추가&rsquo;</strong>를 선택하면 브라우저 UI 없이 전체 화면 앱으로 실행할 수 있습니다.
                  {!pwaState.isSecureContext && (
                    <span className="block mt-1 text-indigo-700">
                      (참고: 원격 접속 시 자동 설치 배너는 HTTPS 환경에서 활성화됩니다.)
                    </span>
                  )}
                </p>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

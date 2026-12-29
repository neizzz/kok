import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Info,
  KeyRound,
  LogOut,
  Plug,
  RefreshCw,
  Save,
  Share,
  ShieldCheck,
  Smartphone,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  formatBuildTime,
  formatVersionLabel,
  getDisplayModeLabel,
} from '../../domain/entities/appInfo.ts';
import { formatRelativeTime } from '../../domain/entities/artifact.ts';
import {
  formatDeviceAgentSummary,
  type IssuedPairingCode,
  type TrustedDevice,
} from '../../domain/entities/auth.ts';
import type { N8nTestResult } from '../../domain/entities/settings.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';
import { Modal } from '../components/Modal.tsx';

type SettingsSection = 'app' | 'n8n' | 'zerotrust' | null;

export function SettingsPage() {
  const qc = useQueryClient();
  const { useCases, pwa, notifier, clock } = useAppServices();

  const { data: settings, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: () => useCases.settings.get(),
  });

  const { data: authStatus } = useQuery({
    queryKey: ['auth-status'],
    queryFn: () => useCases.auth.getStatus(),
    staleTime: 10_000,
  });

  const { data: trustedDevices = [], isLoading: isLoadingDevices } = useQuery({
    queryKey: ['auth-devices'],
    queryFn: () => useCases.auth.listDevices(),
    enabled: Boolean(authStatus?.authenticated),
    staleTime: 10_000,
  });

  const [section, setSection] = useState<SettingsSection>(null);
  const [n8nApiKey, setN8nApiKey] = useState('');
  const [n8nPublicUrl, setN8nPublicUrl] = useState('');
  const [testResult, setTestResult] = useState<N8nTestResult | null>(null);
  const [pwaState, setPwaState] = useState(() => pwa.getState());
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [pairingLabel, setPairingLabel] = useState('');
  const [issuedCode, setIssuedCode] = useState<IssuedPairingCode | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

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

  const pairingMut = useMutation({
    mutationFn: () => useCases.auth.createPairingCode(pairingLabel),
    onSuccess: (issued) => {
      setIssuedCode(issued);
      setPairingLabel('');
      setCopiedCode(false);
    },
  });

  const revokeMut = useMutation({
    mutationFn: (device: TrustedDevice) => useCases.auth.revokeDevice(device.id, device.name),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['auth-devices'] });
      void qc.invalidateQueries({ queryKey: ['auth-status'] });
    },
  });

  const logoutMut = useMutation({
    mutationFn: () => useCases.auth.logout(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['auth-status'] });
    },
  });

  const handleCopyPairingCode = async () => {
    if (!issuedCode) return;
    try {
      await navigator.clipboard.writeText(issuedCode.code);
      setCopiedCode(true);
      notifier.info('등록 코드를 클립보드에 복사했습니다.');
    } catch {
      notifier.info('코드를 직접 선택해 복사해주세요.');
    }
  };

  const handleInstallPwa = async () => {
    const outcome = await pwa.promptInstall();
    if (outcome === 'accepted') {
      notifier.success('KOK 앱 설치를 시작했습니다.');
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

  const menuRow = (
    key: Exclude<SettingsSection, null>,
    icon: ReactNode,
    label: string,
    sub: string,
    trailing?: ReactNode,
  ) => (
    <button
      type="button"
      onClick={() => setSection(key)}
      className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-cream transition-colors"
    >
      <span className="w-9 h-9 rounded-lg bg-soft flex items-center justify-center shrink-0">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink">{label}</span>
        <span className="block text-xs text-muted mt-0.5 truncate">{sub}</span>
      </span>
      {trailing}
      <ChevronRight className="w-4 h-4 text-faint shrink-0" />
    </button>
  );

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <section className="rounded-lg border border-line bg-white p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-deep">App</div>
            <h2 className="text-base font-bold text-ink flex items-center gap-1.5 mt-1">
              <Smartphone className="w-4 h-4 text-gold-deep" />
              앱 설치 및 정보
            </h2>
          </div>
          <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded bg-soft text-charcoal text-[11px] font-mono font-semibold">
            {versionLabel}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
          <div>
            <div className="text-muted">현재 버전</div>
            <div className="mt-0.5 font-mono font-semibold text-ink">{versionLabel}</div>
          </div>
          <div>
            <div className="text-muted">실행 모드</div>
            <div className="mt-0.5 font-semibold text-ink">{getDisplayModeLabel(pwaState.displayMode)}</div>
          </div>
          {buildTimeLabel && (
            <div className="col-span-2">
              <div className="text-muted">빌드 시각</div>
              <div className="mt-0.5 font-mono text-body">{buildTimeLabel}</div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 border-t border-soft pt-4">
          {pwaState.hasUpdate && (
            <button
              type="button"
              onClick={() => pwa.applyUpdate()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-ink hover:bg-brick text-paper text-sm font-semibold transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              새 버전 적용
            </button>
          )}

          {pwaState.isInstalled ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-olive-tint border border-olive-line text-olive text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4" />
              앱으로 설치되어 전체 화면으로 실행 중
            </span>
          ) : pwaState.canInstall ? (
            <button
              type="button"
              onClick={() => void handleInstallPwa()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white hover:bg-gold-tint text-gold-deep border border-gold-line-strong text-sm font-semibold transition-colors"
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-cream border border-line-soft text-body text-xs font-medium disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
              업데이트 확인
            </button>
          )}
        </div>

        {!pwaState.isInstalled && !pwaState.canInstall && (
          <div className="text-xs text-body leading-relaxed flex items-start gap-2 border-t border-soft pt-4">
            {pwaState.isIos ? (
              <>
                <Share className="w-4 h-4 shrink-0 mt-0.5 text-gold-deep" />
                <p>
                  <strong>iOS Safari 설치 방법:</strong> 하단의 <strong>공유</strong> 버튼을 누른 뒤{' '}
                  <strong>&lsquo;홈 화면에 추가&rsquo;</strong>를 선택하면 주소창 없는 전체 화면 앱으로 실행됩니다.
                </p>
              </>
            ) : (
              <>
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-gold-deep" />
                <p>
                  브라우저 메뉴에서 <strong>&lsquo;앱 설치&rsquo;</strong> 또는{' '}
                  <strong>&lsquo;홈 화면에 추가&rsquo;</strong>를 선택하면 브라우저 UI 없이 전체 화면 앱으로 실행할 수
                  있습니다.
                  {!pwaState.isSecureContext && (
                    <span className="block mt-1 text-gold-deep">
                      (참고: 원격 접속 시 자동 설치 배너는 HTTPS 환경에서 활성화됩니다.)
                    </span>
                  )}
                </p>
              </>
            )}
          </div>
        )}
      </section>

      <div className="rounded-lg border border-line bg-white divide-y divide-line overflow-hidden shadow-xs">
        {menuRow(
          'n8n',
          <Plug className="w-4 h-4 text-gold-deep" />,
          'n8n 연동',
          'API Key · 에디터 주소 · 연결 테스트',
          settings?.n8n_public_url ? (
            <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded bg-olive-tint border border-olive-line text-olive text-[11px] font-semibold">
              연결됨
            </span>
          ) : (
            <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded bg-soft border border-line text-muted text-[11px] font-semibold">
              미연결
            </span>
          ),
        )}
        {menuRow(
          'zerotrust',
          <ShieldCheck className="w-4 h-4 text-gold-deep" />,
          'Zero Trust 기기 관리',
          '등록 코드 발급 · 허용 기기 · 세션 잠그기',
          authStatus && (
            <span
              className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${
                authStatus.mode === 'device'
                  ? 'bg-olive-tint text-olive border-olive-line'
                  : authStatus.mode === 'local'
                    ? 'bg-gold-tint text-gold-deep border-gold-line'
                    : 'bg-soft text-muted border-line'
              }`}
            >
              {authStatus.mode === 'device' ? '기기 인증' : authStatus.mode === 'local' ? '로컬' : '비활성'}
            </span>
          ),
        )}
      </div>

      <Modal open={section === 'n8n'} eyebrow="Integration" title="n8n 연동 설정" onClose={() => setSection(null)}>
        {isLoading ? (
          <div className="py-6 text-center text-sm text-muted">연동 설정을 불러오는 중...</div>
        ) : (
          <div className="space-y-5">
            <p className="text-xs text-muted">
              외부 n8n 인스턴스의 API Key와 에디터 주소를 연결합니다. 워크플로 생성·예약·상세 관리는 n8n에서 직접 수행하세요.
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted mb-1">
                  n8n API Key (n8n Settings → n8n API에서 발급)
                </label>
                <input
                  type="password"
                  value={n8nApiKey}
                  onChange={(e) => setN8nApiKey(e.target.value)}
                  placeholder="n8n_api_..."
                  className="w-full rounded-lg border border-line-soft px-3 py-2 text-sm font-mono focus:border-teal focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted mb-1">
                  n8n 에디터 주소 (Public URL)
                </label>
                <input
                  type="text"
                  value={n8nPublicUrl}
                  onChange={(e) => setN8nPublicUrl(e.target.value)}
                  placeholder="https://n8n.example.com 또는 http://localhost:5678"
                  className="w-full rounded-lg border border-line-soft px-3 py-2 text-sm font-mono focus:border-teal focus:outline-none"
                />
                <p className="text-[11px] text-faint mt-1">
                  &lsquo;n8n 에디터 열기&rsquo; 버튼에 사용됩니다. 외부 도메인 또는 LAN IP 주소를 입력하세요.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 border-t border-soft pt-4">
              <button
                type="button"
                disabled={saveMut.isPending}
                onClick={() => saveMut.mutate()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-ink hover:bg-brick disabled:opacity-50 text-paper text-sm font-semibold transition-colors"
              >
                <Save className="w-4 h-4" />
                설정 저장
              </button>

              <button
                type="button"
                disabled={testMut.isPending}
                onClick={() => testMut.mutate()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white hover:bg-cream border border-line-soft text-body text-sm font-medium"
              >
                <Plug className="w-4 h-4" />
                n8n 연결 테스트
              </button>

              {n8nPublicUrl.trim() && (
                <a
                  href={useCases.settings.resolveExternalUrl(n8nPublicUrl.trim())}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white hover:bg-cream text-body border border-line-soft text-sm font-semibold sm:ml-auto"
                >
                  n8n 에디터 열기
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>

            {testResult && (
              <div
                className={`text-sm flex items-center gap-2 ${
                  testResult.ok ? 'text-olive' : 'text-clay'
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

            <p className="text-[11px] text-faint border-t border-soft pt-4">
              내부 통신 주소(<code>N8N_BASE_URL</code>, <code>CALLBACK_BASE_URL</code>)와 웹훅 시크릿(
              <code>WEBHOOK_SECRET</code>)은 서버 <code>.env</code>에서 관리됩니다.
            </p>
          </div>
        )}
      </Modal>

      <Modal
        open={section === 'zerotrust'}
        eyebrow="Zero Trust"
        title="Zero Trust 기기 관리"
        onClose={() => setSection(null)}
      >
        <div className="space-y-5">
          <p className="text-xs text-muted">
            1회용 등록 코드로 허용된 기기만 접속할 수 있으며, 기기별 접근 권한을 즉시 차단할 수 있습니다.
          </p>

          <div className="space-y-2.5">
            <div className="text-xs font-bold text-body">새 기기 등록 코드 발급 (1회용 · 10분 유효)</div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={pairingLabel}
                onChange={(e) => setPairingLabel(e.target.value)}
                placeholder="메모 (선택, 예: 내 갤럭시)"
                maxLength={80}
                className="flex-1 min-w-0 rounded-lg border border-line-soft px-3 py-2 text-xs text-charcoal focus:border-teal focus:outline-none"
              />
              <button
                type="button"
                disabled={pairingMut.isPending}
                onClick={() => pairingMut.mutate()}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-gold-tint text-gold-deep border border-gold-line-strong disabled:opacity-40 text-xs font-semibold transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5" />
                코드 발급
              </button>
            </div>

            {issuedCode && (
              <div className="rounded-lg bg-gold-tint p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] text-ink">
                    새 기기에서 접속 후 아래 코드를 입력하세요 (만료:{' '}
                    {new Date(issuedCode.expires_at).toLocaleTimeString('ko-KR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    )
                  </div>
                  <div className="mt-1 text-lg font-mono font-extrabold tracking-widest text-gold-deep select-all">
                    {issuedCode.code}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyPairingCode()}
                  className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gold-line-strong bg-white text-gold-deep text-xs font-semibold transition-colors"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCode ? '복사됨' : '복사'}
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-soft pt-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-body">허용된 기기 ({trustedDevices.length})</span>
              {authStatus?.mode === 'device' && (
                <button
                  type="button"
                  disabled={logoutMut.isPending}
                  onClick={() => logoutMut.mutate()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-line bg-white hover:bg-cream text-[11px] font-semibold text-muted transition-colors"
                >
                  <LogOut className="w-3 h-3" />
                  세션 잠그기
                </button>
              )}
            </div>

            {isLoadingDevices ? (
              <div className="py-4 text-center text-xs text-faint">기기 목록을 불러오는 중...</div>
            ) : trustedDevices.length === 0 ? (
              <div className="py-4 text-center text-xs text-faint">
                등록된 기기가 아직 없습니다. 위에서 등록 코드를 발급해 스마트폰이나 PC를 등록하세요.
              </div>
            ) : (
              <div className="divide-y divide-soft">
                {trustedDevices.map((device) => (
                  <div key={device.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-ink truncate">{device.name}</span>
                        {device.is_current && (
                          <span className="px-1.5 py-0.5 rounded bg-olive-tint border border-olive-line text-[10px] font-semibold text-olive">
                            현재 기기
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-muted flex flex-wrap items-center gap-1.5">
                        <span>{formatDeviceAgentSummary(device.user_agent)}</span>
                        <span>·</span>
                        <span className="font-mono text-faint">{device.key_fingerprint.slice(0, 8)}</span>
                        <span>·</span>
                        <span>최근 접속 {formatRelativeTime(device.last_seen_at, clock.now())}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={revokeMut.isPending}
                      onClick={() => {
                        if (
                          window.confirm(`'${device.name}' 기기의 접근 권한을 즉시 차단하시겠습니까?`)
                        ) {
                          revokeMut.mutate(device);
                        }
                      }}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-clay-line bg-white hover:bg-clay-tint text-clay text-xs font-semibold disabled:opacity-40 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      차단
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}

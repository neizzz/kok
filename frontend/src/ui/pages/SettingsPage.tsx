import { useEffect, useRef, useState } from 'react';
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
} from '../../domain/entities/appInfo.ts';
import { formatRelativeTime } from '../../domain/entities/artifact.ts';
import {
  formatDeviceAgentSummary,
  type IssuedPairingCode,
  type TrustedDevice,
} from '../../domain/entities/auth.ts';
import type { N8nTestResult } from '../../domain/entities/settings.ts';
import { useAppServices } from '../app/AppServicesContext.tsx';
import { BottomSheet } from '../components/BottomSheet.tsx';

type SettingsSection = 'app' | 'n8n' | 'zerotrust' | null;

const INFO_HINT_WIDTH = 224;
const INFO_HINT_MARGIN = 8;
const INFO_HINT_GAP = 6;

function InfoHint({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; above: boolean } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);

  const reposition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const left = Math.max(
      INFO_HINT_MARGIN,
      Math.min(
        rect.left + rect.width / 2 - INFO_HINT_WIDTH / 2,
        Math.max(INFO_HINT_MARGIN, window.innerWidth - INFO_HINT_WIDTH - INFO_HINT_MARGIN),
      ),
    );
    const above = rect.top >= window.innerHeight - rect.bottom;
    setPos({ left, top: above ? rect.top - INFO_HINT_GAP : rect.bottom + INFO_HINT_GAP, above });
  };

  useEffect(() => {
    if (!open) return;
    reposition();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || tipRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <span className="inline-flex items-center align-middle">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="p-0.5 rounded-full text-faint hover:text-gold-deep transition-colors"
        aria-label="도움말"
        aria-expanded={open}
      >
        <Info className="w-3.5 h-3.5" />
      </button>
      {open && pos && (
        <span
          ref={tipRef}
          role="tooltip"
          style={{
            position: 'fixed',
            left: pos.left,
            top: pos.top,
            width: INFO_HINT_WIDTH,
            transform: pos.above ? 'translateY(-100%)' : undefined,
            zIndex: 9999,
          }}
          className="block rounded-lg bg-ink px-3 py-2 text-left text-[11px] leading-relaxed font-normal normal-case tracking-normal text-paper shadow-lg"
        >
          {text}
        </span>
      )}
    </span>
  );
}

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
      const hasUpdate = await pwa.checkForUpdate();
      if (hasUpdate) {
        notifier.success('새 버전이 준비되었습니다. 설치를 눌러 업데이트하세요.');
      } else {
        notifier.info(`현재 최신 버전(${versionLabel})을 사용 중입니다.`);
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
        <span className="block text-sm font-semibold text-paper">{label}</span>
        <span className="block text-xs text-muted mt-0.5 truncate">{sub}</span>
      </span>
      {trailing}
      <ChevronRight className="w-4 h-4 text-faint shrink-0" />
    </button>
  );

  return (
    <>
      <div className="max-w-3xl mx-auto space-y-3">
        <section className="rounded-lg border border-line bg-charcoal p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-paper flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-gold-deep" />
                앱 설치 및 정보
                <InfoHint text="iOS Safari: 공유 → 홈 화면에 추가. 기타 브라우저: 메뉴 → 앱 설치. 자동 설치 배너는 HTTPS 환경에서만 활성화됩니다." />
              </h2>
            </div>
            <span className="shrink-0 inline-flex items-center gap-1.5">
              <span className="inline-flex items-center px-2 py-0.5 rounded bg-soft text-paper text-[11px] font-mono font-semibold">
                {versionLabel}
              </span>
            </span>
          </div>

          {buildTimeLabel && (
            <div className="text-xs border-t border-soft pt-3">
              <div className="text-muted">빌드 시각</div>
              <div className="mt-0.5 font-mono text-body">{buildTimeLabel}</div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 border-t border-soft pt-4">
            {pwaState.canInstall ? (
              <button
                type="button"
                onClick={() => void handleInstallPwa()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-charcoal hover:bg-gold-tint text-gold-deep border border-gold-line-strong text-sm font-semibold transition-colors"
              >
                <Download className="w-4 h-4" />
                앱으로 설치하기
              </button>
            ) : null}

            {/* 버전 프로브는 빌드 산출물이 돌아가는 곳(배포/컨테이너)에서만 의미 있다. 개발 서버에선 이 버튼을 숨긴다. */}
            {pwaState.updateCheckAvailable ? (
              <>
                <button
                  type="button"
                  disabled={isCheckingUpdate}
                  onClick={() => void handleCheckUpdate()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-charcoal hover:bg-cream border border-line-soft text-body text-xs font-medium disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
                  업데이트 확인
                </button>

                {/* min-w 로 두 상태('새 버전 설치'/'설치됨')의 폭을 고정해 상태 전환 시 흔들리지 않게 한다 */}
                <button
                  type="button"
                  disabled={!pwaState.hasUpdate}
                  onClick={() => pwa.applyUpdate()}
                  className={`inline-flex min-w-[7.5rem] items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    pwaState.hasUpdate
                      ? 'bg-gold hover:bg-gold-line-strong text-paper'
                      : 'bg-olive-tint text-olive border border-olive-line cursor-default'
                  }`}
                >
                  {pwaState.hasUpdate ? (
                    <Download className="w-3.5 h-3.5" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  {pwaState.hasUpdate ? '새 버전 설치' : '설치됨'}
                </button>
              </>
            ) : (
              <span className="text-[11px] text-muted">개발 서버 · 자동 업데이트 대상 아님</span>
            )}
          </div>

        </section>

        <div className="rounded-lg border border-line bg-charcoal divide-y divide-line overflow-hidden shadow-xs">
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
      </div>

      <BottomSheet open={section === 'n8n'} title="n8n 연동 설정" onClose={() => setSection(null)}>
        {isLoading ? (
          <div className="py-6 text-center text-sm text-muted">연동 설정을 불러오는 중...</div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-4">
              <div>
                <label className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted mb-1">
                  n8n API Key
                  <InfoHint text="n8n → Settings → n8n API 에서 발급할 수 있습니다." />
                </label>
                <input
                  type="password"
                  value={n8nApiKey}
                  onChange={(e) => setN8nApiKey(e.target.value)}
                  placeholder="n8n_api_..."
                  className="w-full rounded-lg border border-line-soft px-3 py-2 text-sm font-mono focus:border-gold focus:outline-none"
                />
              </div>

              <div>
                <label className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted mb-1">
                  n8n 에디터 주소 (Public URL)
                  <InfoHint text="'n8n 에디터 열기' 버튼에 사용됩니다. 외부 도메인 또는 LAN IP 주소를 입력하세요." />
                </label>
                <input
                  type="text"
                  value={n8nPublicUrl}
                  onChange={(e) => setN8nPublicUrl(e.target.value)}
                  placeholder="https://n8n.example.com 또는 http://localhost:5678"
                  className="w-full rounded-lg border border-line-soft px-3 py-2 text-sm font-mono focus:border-gold focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 border-t border-soft pt-4">
              <button
                type="button"
                disabled={saveMut.isPending}
                onClick={() => saveMut.mutate()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gold hover:bg-gold-line-strong disabled:opacity-50 text-paper text-sm font-semibold shadow-[0_0_16px_rgba(0,229,255,0.3)] transition-colors"
              >
                <Save className="w-4 h-4" />
                설정 저장
              </button>

              <button
                type="button"
                disabled={testMut.isPending}
                onClick={() => testMut.mutate()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-charcoal hover:bg-cream border border-line-soft text-body text-sm font-medium"
              >
                <Plug className="w-4 h-4" />
                n8n 연결 테스트
              </button>

              {n8nPublicUrl.trim() && (
                <a
                  href={useCases.settings.resolveExternalUrl(n8nPublicUrl.trim())}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-charcoal hover:bg-cream text-body border border-line-soft text-sm font-semibold sm:ml-auto"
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

          </div>
        )}
      </BottomSheet>

      <BottomSheet
        open={section === 'zerotrust'}
        title="Zero Trust 기기 관리"
        onClose={() => setSection(null)}
      >
        <div className="space-y-5">

          <div className="space-y-2.5">
            <div className="flex items-center gap-1 text-xs font-bold text-body">
              새 기기 등록 코드 발급
              <InfoHint text="1회용 코드이며 발급 후 10분간 유효합니다. 새 기기에서 코드를 입력하면 등록됩니다." />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={pairingLabel}
                onChange={(e) => setPairingLabel(e.target.value)}
                placeholder="메모 (선택, 예: 내 갤럭시)"
                maxLength={80}
                className="flex-1 min-w-0 rounded-lg border border-line-soft px-3 py-2 text-xs text-paper focus:border-gold focus:outline-none"
              />
              <button
                type="button"
                disabled={pairingMut.isPending}
                onClick={() => pairingMut.mutate()}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-charcoal hover:bg-gold-tint text-gold-deep border border-gold-line-strong disabled:opacity-40 text-xs font-semibold transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5" />
                코드 발급
              </button>
            </div>

            {issuedCode && (
              <div className="rounded-lg bg-gold-tint p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold text-gold-deep">
                    만료 {new Date(issuedCode.expires_at).toLocaleTimeString('ko-KR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                  <div className="mt-1 text-lg font-mono font-extrabold tracking-widest text-gold-deep select-all">
                    {issuedCode.code}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyPairingCode()}
                  className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gold-line-strong bg-charcoal text-gold-deep text-xs font-semibold transition-colors"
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
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-line bg-charcoal hover:bg-cream text-[11px] font-semibold text-muted transition-colors"
                >
                  <LogOut className="w-3 h-3" />
                  세션 잠그기
                </button>
              )}
            </div>

            {isLoadingDevices ? (
              <div className="py-4 text-center text-xs text-faint">기기 목록을 불러오는 중...</div>
            ) : trustedDevices.length === 0 ? (
              <div className="py-4 text-center text-xs text-faint">등록된 기기가 없습니다.</div>
            ) : (
              <div className="divide-y divide-soft">
                {trustedDevices.map((device) => (
                  <div key={device.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-paper truncate">{device.name}</span>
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
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-clay-line bg-charcoal hover:bg-clay-tint text-clay text-xs font-semibold disabled:opacity-40 transition-colors"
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
      </BottomSheet>
    </>
  );
}

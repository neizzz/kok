import type { PwaInstallOutcome, PwaInstallState, PwaPort } from '../../application/ports/pwa.ts';
import {
  buildVersionProbeUrl,
  canProbeVersion,
  extractEntryAssetHash,
  extractRunningAssetHash,
  isStaleBuild,
  isStandaloneDisplayMode,
  type AppVersionInfo,
  type DisplayMode,
} from '../../domain/entities/appInfo.ts';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

function readBuildAppInfo(): AppVersionInfo {
  return {
    version: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0',
    commitSha: typeof __APP_COMMIT_SHA__ !== 'undefined' ? __APP_COMMIT_SHA__ : '',
    buildTime: typeof __APP_BUILD_TIME__ !== 'undefined' ? __APP_BUILD_TIME__ : '',
  };
}

function detectDisplayMode(): DisplayMode {
  if (typeof window === 'undefined') return 'browser';

  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (window.matchMedia?.('(display-mode: fullscreen)').matches) {
    return 'fullscreen';
  }
  if (window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true) {
    return 'standalone';
  }
  if (window.matchMedia?.('(display-mode: minimal-ui)').matches) {
    return 'minimal-ui';
  }
  return 'browser';
}

function detectIos(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}

/** 현재 문서에 붙은 스크립트 src 목록 (실행 중인 엔트리 번들 해시를 뽑는 데 쓴다). */
function runningScriptSrcs(): string[] {
  if (typeof document === 'undefined') return [];
  return Array.from(document.scripts, (script) => script.src);
}

/** vite 가 주입하는 값이라 순수 Node 테스트에서는 import.meta.env 가 없다 (안전하게 읽는다). */
function isDevBuild(): boolean {
  return import.meta.env?.DEV === true;
}

/** 빌드 시 정해지는 앱 base (기본 `/`). 어떤 base 로 배포돼도 자기 화면의 HTML 을 대조하게 한다. */
function appBase(): string {
  return import.meta.env?.BASE_URL ?? '/';
}

/**
 * 업데이트 감지의 단일 진실은 서버 번들 프로브다 (probeStaleVersion).
 *
 * 서비스워커의 waiting/installing 상태는 업데이트 신호로 쓰지 않는다 —
 * 그 상태는 브라우저 일정(iOS 는 최대 하루)에 좌우되고, 이미 실행 중인
 * 번들과 같은 버전의 SW 가 waiting 에 남아 "설치"를 반복하게 만드는 주범이었다.
 */
export class BrowserPwaManager implements PwaPort {
  private readonly appInfo: AppVersionInfo;
  private readonly listeners = new Set<(state: PwaInstallState) => void>();
  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private initialized = false;
  private state: PwaInstallState;

  constructor(appInfo?: AppVersionInfo) {
    this.appInfo = readBuildAppInfo();
    const displayMode = detectDisplayMode();
    const isBrowser = typeof window !== 'undefined';
    this.state = {
      displayMode,
      isInstalled: isStandaloneDisplayMode(displayMode),
      canInstall: false,
      isIos: detectIos(),
      isSecureContext: isBrowser ? Boolean(window.isSecureContext) : true,
      hasUpdate: false,
      // init() 에서 판단한다: 순수 Node 테스트에는 import.meta 도 document 도 없다.
      updateCheckAvailable: false,
    };
  }

  getAppInfo(): AppVersionInfo {
    return this.appInfo;
  }

  getState(): PwaInstallState {
    return this.state;
  }

  subscribe(listener: (state: PwaInstallState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  init(): void {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.deferredPrompt = event as BeforeInstallPromptEvent;
      this.updateState({ canInstall: true });
    });

    window.addEventListener('appinstalled', () => {
      this.deferredPrompt = null;
      const displayMode = detectDisplayMode();
      this.updateState({
        displayMode,
        isInstalled: true,
        canInstall: false,
      });
    });

    for (const query of [
      '(display-mode: fullscreen)',
      '(display-mode: standalone)',
      '(display-mode: minimal-ui)',
    ]) {
      const mql = window.matchMedia?.(query);
      if (mql?.addEventListener) {
        mql.addEventListener('change', () => {
          const displayMode = detectDisplayMode();
          this.updateState({
            displayMode,
            isInstalled: isStandaloneDisplayMode(displayMode) || this.state.isInstalled,
          });
        });
      }
    }

    // 개발 서버에서는 빌드 산출물이 없어 프로브가 항상 '최신' 이라 거짓말한다 → 판단을 init 으로 미룬다.
    this.updateState({
      updateCheckAvailable: canProbeVersion({
        isDev: isDevBuild(),
        currentHash: extractRunningAssetHash(runningScriptSrcs()),
      }),
    });

    // 설치가 가능하려면 SW 등록이 필요하다(Chrome). 콘텐츠 캐싱은 하지 않는 패스스루 SW 다.
    if ('serviceWorker' in navigator && !isDevBuild()) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
    }

    this.startStaleVersionProbe();
  }

  async promptInstall(): Promise<PwaInstallOutcome> {
    if (!this.deferredPrompt) {
      return 'unavailable';
    }
    const promptEvent = this.deferredPrompt;
    this.deferredPrompt = null;
    this.updateState({ canInstall: false });

    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      this.updateState({ isInstalled: true });
    }
    return outcome;
  }

  /** 버전 프로브를 즉시 재실행해 새 버전 감지 여부를 돌려준다. */
  async checkForUpdate(): Promise<boolean> {
    if (typeof document === 'undefined') return false;
    if (!this.state.hasUpdate) {
      await this.probeStaleVersion();
    }
    return this.state.hasUpdate;
  }

  /**
   * 새 버전 설치: 캐시 버스팅 쿼리로 현재 경로를 다시 열어
   * SW/HTTP 캐시 상태와 무관하게 새 HTML·JS를 받아낸다.
   * 부팅 후 프로브가 해시를 대조해 일치하면 hasUpdate 가 저절로 꺼진다 (버튼 1회 = 완료).
   */
  applyUpdate(): void {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('_r', String(Date.now()));
    window.location.replace(url.toString());
  }

  /**
   * 캐시 버스팅 쿼리로 index.html을 직접 받아 실행 중인 엔트리 번들 해시와 비교한다.
   * 유일한 쿼리 파라미터 덕분에 HTTP 캐시/SW를 우회하므로 어떤 클라이언트 상태에서도 동작한다.
   */
  private async probeStaleVersion(): Promise<void> {
    if (this.state.hasUpdate || !this.state.updateCheckAvailable) return;
    try {
      const probeUrl = `${buildVersionProbeUrl(appBase())}?_stale=${Date.now()}`;
      const response = await fetch(probeUrl, { cache: 'no-store' });
      if (!response.ok) return;
      const remoteHash = extractEntryAssetHash(await response.text());
      if (isStaleBuild({ remoteHash, currentHash: extractRunningAssetHash(runningScriptSrcs()) })) {
        this.updateState({ hasUpdate: true });
      }
    } catch {
      // 네트워크 실패는 최신으로 간주한다.
    }
  }

  /** 프로브 주기는 부팅 3초 후 / 10분 / 화면이 다시 보일 때. */
  private startStaleVersionProbe(): void {
    if (!this.state.updateCheckAvailable) return;
    const run = () => void this.probeStaleVersion();
    window.setTimeout(run, 3_000);
    window.setInterval(run, 10 * 60_000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') run();
    });
  }

  private updateState(patch: Partial<PwaInstallState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }
}

import type {
  PwaInstallOutcome,
  PwaInstallState,
  PwaPort,
  PwaUpdateCheckOutcome,
} from '../../application/ports/pwa.ts';
import {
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

export class BrowserPwaManager implements PwaPort {
  private readonly appInfo: AppVersionInfo;
  private readonly listeners = new Set<(state: PwaInstallState) => void>();
  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private registration: ServiceWorkerRegistration | null = null;
  private initialized = false;
  private state: PwaInstallState;

  constructor(appInfo?: AppVersionInfo) {
    this.appInfo = appInfo ?? readBuildAppInfo();
    const displayMode = detectDisplayMode();
    const isBrowser = typeof window !== 'undefined';
    this.state = {
      displayMode,
      isInstalled: isStandaloneDisplayMode(displayMode),
      canInstall: false,
      isIos: detectIos(),
      isSecureContext: isBrowser ? Boolean(window.isSecureContext) : true,
      hasUpdate: false,
      swSupported: isBrowser && 'serviceWorker' in navigator,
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

    if ('serviceWorker' in navigator && !import.meta.env.DEV) {
      void this.registerServiceWorker();
    }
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

  async checkForUpdate(): Promise<PwaUpdateCheckOutcome> {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return 'unsupported';
    }
    if (!this.registration) {
      await this.registerServiceWorker();
    }
    if (!this.registration) {
      return 'unsupported';
    }

    await this.registration.update();
    if (this.registration.waiting || this.registration.installing) {
      this.updateState({ hasUpdate: true });
      return 'updated';
    }
    return 'up-to-date';
  }

  applyUpdate(): void {
    if (typeof window === 'undefined') return;
    if (this.registration?.waiting) {
      this.registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
    window.location.reload();
  }

  private async registerServiceWorker(): Promise<void> {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js', {
        scope: '/',
        updateViaCache: 'none',
      });
      this.registration = registration;

      if (registration.waiting) {
        this.updateState({ hasUpdate: true });
      }

      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            this.updateState({ hasUpdate: true });
          }
        });
      });
    } catch {
      // Service worker registration can fail on non-HTTPS LAN origins; keep app functional.
    }
  }

  private updateState(patch: Partial<PwaInstallState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }
}

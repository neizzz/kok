import type { AppVersionInfo, DisplayMode } from '../../domain/entities/appInfo.ts';

export interface PwaInstallState {
  displayMode: DisplayMode;
  isInstalled: boolean;
  canInstall: boolean;
  isIos: boolean;
  isSecureContext: boolean;
  /** 서버 번들이 실행 중인 번들보다 새 버전일 때만 켜진다 (버전 프로브가 단독 판정). */
  hasUpdate: boolean;
  /** 버전 프로브가 실제로 동작하는 환경인지 (빌드 산출물이 돌아가는 곳만 true). */
  updateCheckAvailable: boolean;
}

export type PwaInstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

export interface PwaPort {
  getAppInfo(): AppVersionInfo;
  getState(): PwaInstallState;
  subscribe(listener: (state: PwaInstallState) => void): () => void;
  init(): void;
  promptInstall(): Promise<PwaInstallOutcome>;
  /** 버전 프로브를 즉시 다시 돌린다. 새 버전이 감지됐으면 true. */
  checkForUpdate(): Promise<boolean>;
  applyUpdate(): void;
}

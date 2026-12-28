import type { AppVersionInfo, DisplayMode } from '../../domain/entities/appInfo.ts';

export interface PwaInstallState {
  displayMode: DisplayMode;
  isInstalled: boolean;
  canInstall: boolean;
  isIos: boolean;
  isSecureContext: boolean;
  hasUpdate: boolean;
  swSupported: boolean;
}

export type PwaInstallOutcome = 'accepted' | 'dismissed' | 'unavailable';
export type PwaUpdateCheckOutcome = 'updated' | 'up-to-date' | 'unsupported';

export interface PwaPort {
  getAppInfo(): AppVersionInfo;
  getState(): PwaInstallState;
  subscribe(listener: (state: PwaInstallState) => void): () => void;
  init(): void;
  promptInstall(): Promise<PwaInstallOutcome>;
  checkForUpdate(): Promise<PwaUpdateCheckOutcome>;
  applyUpdate(): void;
}

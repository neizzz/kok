import { HttpAssetGateway } from './adapters/http/assetHttpGateway.ts';
import { HttpAuthGateway } from './adapters/http/authHttpGateway.ts';
import { HttpHoloboxGateway } from './adapters/http/holoboxHttpGateway.ts';
import { HttpJobGateway } from './adapters/http/jobHttpGateway.ts';
import { HttpProjectGateway } from './adapters/http/projectHttpGateway.ts';
import { HttpSettingsGateway } from './adapters/http/settingsHttpGateway.ts';
import { ToastStore } from './adapters/notifications/toastStore.ts';
import type { AuthGateway, DeviceKeyStorePort } from './application/ports/auth.ts';
import type {
  AssetGateway,
  HoloboxGateway,
  JobGateway,
  ProjectGateway,
  SettingsGateway,
} from './application/ports/gateways.ts';
import type { NotifierPort } from './application/ports/notifier.ts';
import type { PwaPort } from './application/ports/pwa.ts';
import type { Clock, HostEnvironment } from './application/ports/system.ts';
import { AssetUseCases } from './application/useCases/assets.ts';
import { AuthUseCases } from './application/useCases/auth.ts';
import { HoloboxUseCases } from './application/useCases/holobox.ts';
import { JobUseCases } from './application/useCases/jobs.ts';
import { ProjectUseCases } from './application/useCases/projects.ts';
import { SettingsUseCases } from './application/useCases/settings.ts';
import { BrowserPwaManager } from './infrastructure/browser/browserPwa.ts';
import { BrowserHostEnvironment, SystemClock } from './infrastructure/browser/browserSystem.ts';
import { WebCryptoDeviceKeyStore } from './infrastructure/browser/webCryptoDeviceKeyStore.ts';
import { FetchHttpTransport } from './infrastructure/http/fetchHttpTransport.ts';

export interface FrontendContainerDependencies {
  assetGateway?: AssetGateway;
  authGateway?: AuthGateway;
  holoboxGateway?: HoloboxGateway;
  deviceKeyStore?: DeviceKeyStorePort;
  jobGateway: JobGateway;
  projectGateway: ProjectGateway;
  settingsGateway: SettingsGateway;
  notifier: NotifierPort;
  clock?: Clock;
  hostEnv?: HostEnvironment;
  pwa?: PwaPort;
}

export interface FrontendContainer {
  notifier: NotifierPort;
  clock: Clock;
  pwa: PwaPort;
  useCases: {
    assets: AssetUseCases;
    auth: AuthUseCases;
    holobox: HoloboxUseCases;
    jobs: JobUseCases;
    projects: ProjectUseCases;
    settings: SettingsUseCases;
  };
}

const NOOP_ASSET_GATEWAY: AssetGateway = {
  listAssets: async () => [],
  getAsset: async () => {
    throw new Error('AssetGateway not configured');
  },
  createAsset: async () => {
    throw new Error('AssetGateway not configured');
  },
  mergePersona: async () => {
    throw new Error('AssetGateway not configured');
  },
  updateAsset: async () => {
    throw new Error('AssetGateway not configured');
  },
  deleteAsset: async () => undefined,
};

const NOOP_HOLOBOX_GATEWAY: HoloboxGateway = {
  getStatus: async () => ({
    ok: false,
    base_url: '',
    version: null,
    message: 'HoloboxGateway not configured',
  }),
  listPersonas: async () => ({
    connected: false,
    base_url: '',
    error: 'HoloboxGateway not configured',
    personas: [],
  }),
  listPersonaReactions: async () => ({
    connected: false,
    base_url: '',
    error: 'HoloboxGateway not configured',
    reactions: [],
  }),
  applyPersona: async () => {
    throw new Error('HoloboxGateway not configured');
  },
  applyReaction: async () => {
    throw new Error('HoloboxGateway not configured');
  },
};

const NOOP_AUTH_GATEWAY: AuthGateway = {
  getStatus: async () => ({
    enabled: false,
    authenticated: true,
    mode: 'disabled',
    device: null,
    has_registered_devices: false,
    bootstrap_available: false,
  }),
  registerDevice: async () => {
    throw new Error('AuthGateway not configured');
  },
  createChallenge: async () => {
    throw new Error('AuthGateway not configured');
  },
  verifyChallenge: async () => {
    throw new Error('AuthGateway not configured');
  },
  logout: async () => undefined,
  listDevices: async () => [],
  createPairingCode: async () => {
    throw new Error('AuthGateway not configured');
  },
  revokeDevice: async () => undefined,
};

const NOOP_KEY_STORE: DeviceKeyStorePort = {
  isSupported: () => false,
  getStoredDeviceId: async () => null,
  generateAndStorePendingKeyPair: async () => {
    throw new Error('DeviceKeyStore not configured');
  },
  commitPendingKeyPair: async () => undefined,
  signMessage: async () => {
    throw new Error('DeviceKeyStore not configured');
  },
  clear: async () => undefined,
};

export function buildFrontendContainer(deps: FrontendContainerDependencies): FrontendContainer {
  const clock = deps.clock ?? new SystemClock();
  const hostEnv = deps.hostEnv ?? new BrowserHostEnvironment();
  const pwa = deps.pwa ?? new BrowserPwaManager();

  return {
    notifier: deps.notifier,
    clock,
    pwa,
    useCases: {
      assets: new AssetUseCases(deps.assetGateway ?? NOOP_ASSET_GATEWAY, deps.notifier),
      auth: new AuthUseCases(
        deps.authGateway ?? NOOP_AUTH_GATEWAY,
        deps.deviceKeyStore ?? NOOP_KEY_STORE,
        deps.notifier,
      ),
      holobox: new HoloboxUseCases(deps.holoboxGateway ?? NOOP_HOLOBOX_GATEWAY, deps.notifier),
      jobs: new JobUseCases(deps.jobGateway, deps.notifier),
      projects: new ProjectUseCases(deps.projectGateway, deps.notifier),
      settings: new SettingsUseCases(deps.settingsGateway, deps.notifier, hostEnv),
    },
  };
}

export function buildProductionFrontendContainer(apiBaseUrl = ''): FrontendContainer {
  const clock = new SystemClock();
  const hostEnv = new BrowserHostEnvironment();
  const http = new FetchHttpTransport(apiBaseUrl);
  const notifier = new ToastStore(clock);

  return buildFrontendContainer({
    assetGateway: new HttpAssetGateway(http),
    authGateway: new HttpAuthGateway(http),
    holoboxGateway: new HttpHoloboxGateway(http),
    deviceKeyStore: new WebCryptoDeviceKeyStore(),
    jobGateway: new HttpJobGateway(http),
    projectGateway: new HttpProjectGateway(http),
    settingsGateway: new HttpSettingsGateway(http),
    notifier,
    clock,
    hostEnv,
  });
}

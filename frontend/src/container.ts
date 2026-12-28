import { HttpJobGateway } from './adapters/http/jobHttpGateway.ts';
import { HttpProjectGateway } from './adapters/http/projectHttpGateway.ts';
import { HttpSettingsGateway } from './adapters/http/settingsHttpGateway.ts';
import { ToastStore } from './adapters/notifications/toastStore.ts';
import type {
  JobGateway,
  ProjectGateway,
  SettingsGateway,
} from './application/ports/gateways.ts';
import type { NotifierPort } from './application/ports/notifier.ts';
import type { PwaPort } from './application/ports/pwa.ts';
import type { Clock, HostEnvironment } from './application/ports/system.ts';
import { JobUseCases } from './application/useCases/jobs.ts';
import { ProjectUseCases } from './application/useCases/projects.ts';
import { SettingsUseCases } from './application/useCases/settings.ts';
import { BrowserPwaManager } from './infrastructure/browser/browserPwa.ts';
import { BrowserHostEnvironment, SystemClock } from './infrastructure/browser/browserSystem.ts';
import { FetchHttpTransport } from './infrastructure/http/fetchHttpTransport.ts';

export interface FrontendContainerDependencies {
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
    jobs: JobUseCases;
    projects: ProjectUseCases;
    settings: SettingsUseCases;
  };
}

export function buildFrontendContainer(deps: FrontendContainerDependencies): FrontendContainer {
  const clock = deps.clock ?? new SystemClock();
  const hostEnv = deps.hostEnv ?? new BrowserHostEnvironment();
  const pwa = deps.pwa ?? new BrowserPwaManager();

  return {
    notifier: deps.notifier,
    clock,
    pwa,
    useCases: {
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
    jobGateway: new HttpJobGateway(http),
    projectGateway: new HttpProjectGateway(http),
    settingsGateway: new HttpSettingsGateway(http),
    notifier,
    clock,
    hostEnv,
  });
}

import { HttpBlueprintGateway } from './adapters/http/blueprintHttpGateway.ts';
import { HttpJobGateway } from './adapters/http/jobHttpGateway.ts';
import { HttpScheduleGateway } from './adapters/http/scheduleHttpGateway.ts';
import { HttpSettingsGateway } from './adapters/http/settingsHttpGateway.ts';
import { ToastStore } from './adapters/notifications/toastStore.ts';
import type {
  BlueprintGateway,
  JobGateway,
  ScheduleGateway,
  SettingsGateway,
} from './application/ports/gateways.ts';
import type { NotifierPort } from './application/ports/notifier.ts';
import type { Clock, HostEnvironment } from './application/ports/system.ts';
import { BlueprintUseCases } from './application/useCases/blueprints.ts';
import { JobUseCases } from './application/useCases/jobs.ts';
import { ScheduleUseCases } from './application/useCases/schedules.ts';
import { SettingsUseCases } from './application/useCases/settings.ts';
import { BrowserHostEnvironment, SystemClock } from './infrastructure/browser/browserSystem.ts';
import { FetchHttpTransport } from './infrastructure/http/fetchHttpTransport.ts';

export interface FrontendContainerDependencies {
  jobGateway: JobGateway;
  blueprintGateway: BlueprintGateway;
  scheduleGateway: ScheduleGateway;
  settingsGateway: SettingsGateway;
  notifier: NotifierPort;
  clock?: Clock;
  hostEnv?: HostEnvironment;
}

export interface FrontendContainer {
  notifier: NotifierPort;
  clock: Clock;
  useCases: {
    jobs: JobUseCases;
    blueprints: BlueprintUseCases;
    schedules: ScheduleUseCases;
    settings: SettingsUseCases;
  };
}

export function buildFrontendContainer(deps: FrontendContainerDependencies): FrontendContainer {
  const clock = deps.clock ?? new SystemClock();
  const hostEnv = deps.hostEnv ?? new BrowserHostEnvironment();

  return {
    notifier: deps.notifier,
    clock,
    useCases: {
      jobs: new JobUseCases(deps.jobGateway, deps.notifier),
      blueprints: new BlueprintUseCases(deps.blueprintGateway),
      schedules: new ScheduleUseCases(deps.scheduleGateway, clock),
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
    blueprintGateway: new HttpBlueprintGateway(http),
    scheduleGateway: new HttpScheduleGateway(http),
    settingsGateway: new HttpSettingsGateway(http),
    notifier,
    clock,
    hostEnv,
  });
}

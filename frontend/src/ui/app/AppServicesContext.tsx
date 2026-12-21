import { createContext, useContext, type ReactNode } from 'react';
import type { NotifierPort } from '../../application/ports/notifier.ts';
import type { Clock } from '../../application/ports/system.ts';
import type { BlueprintUseCases } from '../../application/useCases/blueprints.ts';
import type { JobUseCases } from '../../application/useCases/jobs.ts';
import type { ScheduleUseCases } from '../../application/useCases/schedules.ts';
import type { SettingsUseCases } from '../../application/useCases/settings.ts';

export interface AppServices {
  notifier: NotifierPort;
  clock: Clock;
  useCases: {
    jobs: JobUseCases;
    blueprints: BlueprintUseCases;
    schedules: ScheduleUseCases;
    settings: SettingsUseCases;
  };
}

const AppServicesContext = createContext<AppServices | null>(null);

export function AppServicesProvider({
  services,
  children,
}: {
  services: AppServices;
  children: ReactNode;
}) {
  return <AppServicesContext.Provider value={services}>{children}</AppServicesContext.Provider>;
}

export function useAppServices(): AppServices {
  const ctx = useContext(AppServicesContext);
  if (!ctx) {
    throw new Error('useAppServices must be used within AppServicesProvider');
  }
  return ctx;
}

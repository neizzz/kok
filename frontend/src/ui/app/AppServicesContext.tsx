import { createContext, useContext, type ReactNode } from 'react';
import type { NotifierPort } from '../../application/ports/notifier.ts';
import type { PwaPort } from '../../application/ports/pwa.ts';
import type { Clock } from '../../application/ports/system.ts';
import type { AssetUseCases } from '../../application/useCases/assets.ts';
import type { AuthUseCases } from '../../application/useCases/auth.ts';
import type { HoloboxUseCases } from '../../application/useCases/holobox.ts';
import type { JobUseCases } from '../../application/useCases/jobs.ts';
import type { ProjectUseCases } from '../../application/useCases/projects.ts';
import type { SettingsUseCases } from '../../application/useCases/settings.ts';

export interface AppServices {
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

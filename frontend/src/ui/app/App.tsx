import { useMemo } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import {
  notifyApplicationError,
  shouldRetryQueryError,
} from '../../application/useCases/errorHandling.ts';
import { Layout } from '../components/Layout.tsx';
import { ToastViewport } from '../components/ToastViewport.tsx';
import { BlueprintsPage } from '../pages/BlueprintsPage.tsx';
import { InboxPage } from '../pages/InboxPage.tsx';
import { JobDetailPage } from '../pages/JobDetailPage.tsx';
import { SavedPage } from '../pages/SavedPage.tsx';
import { SchedulesPage } from '../pages/SchedulesPage.tsx';
import { SettingsPage } from '../pages/SettingsPage.tsx';
import { AppServicesProvider, type AppServices } from './AppServicesContext.tsx';

export function App({ services }: { services: AppServices }) {
  const queryClient = useMemo(
    () =>
      new QueryClient({
        queryCache: new QueryCache({
          onError: (error, query) => {
            if (query.meta?.silentError) return;
            notifyApplicationError(error, services.notifier);
          },
        }),
        mutationCache: new MutationCache({
          onError: (error, _variables, _context, mutation) => {
            if (mutation.meta?.silentError) return;
            notifyApplicationError(error, services.notifier);
          },
        }),
        defaultOptions: {
          queries: {
            staleTime: 2000,
            refetchOnWindowFocus: true,
            retry: shouldRetryQueryError,
          },
        },
      }),
    [services.notifier],
  );

  return (
    <AppServicesProvider services={services}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<InboxPage />} />
              <Route path="/saved" element={<SavedPage />} />
              <Route path="/blueprints" element={<BlueprintsPage />} />
              <Route path="/schedules" element={<SchedulesPage />} />
              <Route path="/jobs/:jobId" element={<JobDetailPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
        <ToastViewport />
      </QueryClientProvider>
    </AppServicesProvider>
  );
}

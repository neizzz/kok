import { useMemo } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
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
import { AppError } from '../../domain/errors.ts';
import { Layout } from '../components/Layout.tsx';
import { ToastViewport } from '../components/ToastViewport.tsx';
import { ZeroTrustGate } from '../components/ZeroTrustGate.tsx';
import { HoloboxPersonaCreatePage } from '../pages/HoloboxPersonaCreatePage.tsx';
import { HoloboxReactionCreatePage } from '../pages/HoloboxReactionCreatePage.tsx';
import { InboxPage } from '../pages/InboxPage.tsx';
import { JobDetailPage } from '../pages/JobDetailPage.tsx';
import { SavedPage } from '../pages/SavedPage.tsx';
import { SettingsPage } from '../pages/SettingsPage.tsx';
import { StudioHubPage } from '../pages/StudioHubPage.tsx';
import { StudioProjectPage } from '../pages/StudioProjectPage.tsx';
import { AppServicesProvider, type AppServices } from './AppServicesContext.tsx';

export function App({ services }: { services: AppServices }) {
  const queryClient = useMemo(() => {
    const client = new QueryClient({
      queryCache: new QueryCache({
        onError: (error, query) => {
          if (error instanceof AppError && error.status === 401) {
            void client.invalidateQueries({ queryKey: ['auth-status'] });
            return;
          }
          if (query.meta?.silentError) return;
          notifyApplicationError(error, services.notifier);
        },
      }),
      mutationCache: new MutationCache({
        onError: (error, _variables, _context, mutation) => {
          if (error instanceof AppError && error.status === 401) {
            void client.invalidateQueries({ queryKey: ['auth-status'] });
          }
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
    });
    return client;
  }, [services.notifier]);

  return (
    <AppServicesProvider services={services}>
      <QueryClientProvider client={queryClient}>
        <ZeroTrustGate>
          <BrowserRouter basename={import.meta.env.BASE_URL}>
            <Routes>
              <Route element={<Layout />}>
                <Route path="/" element={<InboxPage />} />
                <Route path="/saved" element={<SavedPage />} />
                <Route path="/studio" element={<StudioHubPage />} />
                <Route path="/studio/holobox/persona" element={<HoloboxPersonaCreatePage />} />
                <Route path="/studio/holobox/reaction" element={<HoloboxReactionCreatePage />} />
                <Route path="/studio/:projectKey" element={<StudioProjectPage />} />
                <Route path="/jobs/:jobId" element={<JobDetailPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </ZeroTrustGate>
        <ToastViewport />
      </QueryClientProvider>
    </AppServicesProvider>
  );
}

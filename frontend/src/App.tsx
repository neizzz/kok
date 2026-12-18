import { BrowserRouter, Route, Routes } from 'react-router-dom';
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { ApiError } from './api/client';
import { Layout } from './components/Layout';
import { ToastViewport } from './components/ToastViewport';
import { toast } from './lib/toast';
import { BlueprintsPage } from './pages/BlueprintsPage';
import { InboxPage } from './pages/InboxPage';
import { JobDetailPage } from './pages/JobDetailPage';
import { SchedulesPage } from './pages/SchedulesPage';
import { SettingsPage } from './pages/SettingsPage';

function notifyApiError(error: unknown) {
  if (error instanceof ApiError) {
    toast.error(error.message, {
      title: error.status === 0 ? '네트워크 오류' : 'API 요청 실패',
      badge: error.status > 0 ? `HTTP ${error.status}` : undefined,
    });
    return;
  }
  const message = error instanceof Error ? error.message : '요청 처리 중 오류가 발생했습니다.';
  toast.error(message, { title: 'API 요청 실패' });
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      if (query.meta?.silentError) return;
      notifyApiError(error);
    },
  }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      if (mutation.meta?.silentError) return;
      notifyApiError(error);
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 2000,
      refetchOnWindowFocus: true,
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
          return false;
        }
        return failureCount < 1;
      },
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<InboxPage />} />
            <Route path="/blueprints" element={<BlueprintsPage />} />
            <Route path="/schedules" element={<SchedulesPage />} />
            <Route path="/jobs/:jobId" element={<JobDetailPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
      <ToastViewport />
    </QueryClientProvider>
  );
}

export default App;

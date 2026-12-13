import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { NflBrandMark } from '@/components/NflBrandMark';

const LoginPage = lazy(() =>
  import('@/pages/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const PoolsHomePage = lazy(() =>
  import('@/pages/PoolsHomePage').then((m) => ({ default: m.PoolsHomePage })),
);
const PoolDetailPage = lazy(() =>
  import('@/pages/PoolDetailPage').then((m) => ({ default: m.PoolDetailPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      retry: 1,
    },
  },
});

const PageFallback: React.FC = () => (
  <div className="stadium-bg flex min-h-screen flex-col items-center justify-center gap-4 px-4">
    <NflBrandMark size="md" />
    <div className="flex items-center gap-2.5 text-xs font-medium text-slate-400">
      <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-600 border-t-amber-400" />
      <span>Carregando NFL Friends Pick&apos;em...</span>
    </div>
  </div>
);

const AppRoutes: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <PageFallback />;
  }

  if (!isAuthenticated) {
    return (
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="*" element={<LoginPage />} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/" element={<PoolsHomePage />} />
        <Route path="/pools/:poolId" element={<PoolDetailPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
        <Toaster theme="dark" position="top-center" richColors />
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;

import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { NuqsAdapter } from 'nuqs/adapters/react-router/v7';
import type { ReactNode } from 'react';
import { Outlet } from 'react-router';

/** Providers that live outside the router. Feature-scoped providers (stores, compound contexts) live in the feature. */
export function AppProviders({ queryClient, children }: { queryClient: QueryClient; children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

/** Root layout route: providers that need router context (nuqs's adapter uses useNavigate) render inside the router. */
export function RouterProviders() {
  return (
    <NuqsAdapter>
      <Outlet />
    </NuqsAdapter>
  );
}

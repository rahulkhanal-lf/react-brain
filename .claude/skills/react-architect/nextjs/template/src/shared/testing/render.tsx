import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderOptions } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NuqsTestingAdapter, type OnUrlUpdateFunction } from 'nuqs/adapters/testing';
import type { ReactElement, ReactNode } from 'react';

export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
      mutations: { retry: false },
    },
  });
}

type ProviderOptions = {
  queryClient?: QueryClient;
  searchParams?: string | Record<string, string>;
  onUrlUpdate?: OnUrlUpdateFunction;
};

export function createWrapper({ queryClient = createTestQueryClient(), searchParams, onUrlUpdate }: ProviderOptions = {}) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <NuqsTestingAdapter searchParams={searchParams} onUrlUpdate={onUrlUpdate} hasMemory>
          {children}
        </NuqsTestingAdapter>
      </QueryClientProvider>
    );
  };
}

export function renderWithProviders(
  ui: ReactElement,
  { queryClient = createTestQueryClient(), searchParams, onUrlUpdate, ...options }: ProviderOptions & Omit<RenderOptions, 'wrapper'> = {},
) {
  const user = userEvent.setup();
  const result = render(ui, { wrapper: createWrapper({ queryClient, searchParams, onUrlUpdate }), ...options });
  return { ...result, user, queryClient };
}

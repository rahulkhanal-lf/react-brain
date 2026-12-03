import { QueryClient } from '@tanstack/react-query';
import { isRetryable } from '@/shared/domain/errors';

/** One client per app instance: created once in app/main.tsx, and fresh per test. */
export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        retry: (failureCount, error) => isRetryable(error) && failureCount < 2,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

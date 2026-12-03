import type { QueryClient } from '@tanstack/react-query';
import { redirect, type LoaderFunctionArgs } from 'react-router';
import { userQueries } from '@/features/users';
import { isAppError } from '@/shared/domain/errors';

/** Route guard: loads the current user into the Query cache, or redirects to /login on 401. */
export const createRequireUser =
  (queryClient: QueryClient) =>
  async ({ request }: LoaderFunctionArgs) => {
    try {
      return await queryClient.query(userQueries.current());
    } catch (error) {
      if (isAppError(error) && error.code === 'UNAUTHORIZED') {
        const { pathname, search } = new URL(request.url);
        throw redirect(`/login?returnTo=${encodeURIComponent(pathname + search)}`);
      }
      throw error;
    }
  };

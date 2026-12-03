import { dehydrate, HydrationBoundary, noop } from '@tanstack/react-query';
import type { Metadata } from 'next';
import type { SearchParams } from 'nuqs/server';
import { loadUsersSearchParams, toListUsersParams, UsersTable } from '@/features/users';
import { getServerUserQueries } from '@/features/users/server';
import { getQueryClient } from '@/shared/lib/query-client';

// Dashboard route: the (dashboard) layout sets robots noindex; no SEO work here.
export const metadata: Metadata = { title: 'Users' };

export default async function UsersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  // Same parsers + mapper as the client => same Query key => the client hydrates without refetching.
  const params = toListUsersParams(loadUsersSearchParams(await searchParams));
  const queryClient = getQueryClient();
  const userQueries = await getServerUserQueries();

  // Prefetch = fetch and swallow errors; the client component renders the error state.
  // Older TanStack Query 5.x without queryClient.query(): use queryClient.prefetchQuery(options).
  await Promise.all([
    queryClient.query(userQueries.list(params)).catch(noop),
    queryClient.query(userQueries.current()).catch(noop),
  ]);

  return (
    <main className="container mx-auto py-8">
      <HydrationBoundary state={dehydrate(queryClient)}>
        <UsersTable />
      </HydrationBoundary>
    </main>
  );
}

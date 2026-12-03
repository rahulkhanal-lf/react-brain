import { noop, type QueryClient } from '@tanstack/react-query';
import type { LoaderFunctionArgs } from 'react-router';
import { loadUsersSearchParams, toListUsersParams, userQueries, UsersTable } from '@/features/users';

// Route loader prefetch: fetch in parallel with the route chunk, before render.
// Same parsers and mapper as the component => same Query key => no second request.
export const createUsersLoader =
  (queryClient: QueryClient) =>
  async ({ request }: LoaderFunctionArgs) => {
    const params = toListUsersParams(loadUsersSearchParams(request.url));
    await queryClient.query(userQueries.list(params)).catch(noop); // errors render in the table, not the route
    return null;
  };

export function Component() {
  return (
    <main className="container mx-auto py-8">
      <UsersTable />
    </main>
  );
}

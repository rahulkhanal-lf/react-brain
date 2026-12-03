'use client';

import { useQuery } from '@tanstack/react-query';
import type { PaginationState, SortingState, Updater } from '@tanstack/react-table';
import { useQueryStates } from 'nuqs';
import { useEffect, useRef } from 'react';
import { toUserMessage } from '@/shared/lib/error-messages';
import { Button } from '@/shared/ui/button';
import { DataTable } from '@/shared/ui/data-table';
import { Input } from '@/shared/ui/input';
import { isUserSortField } from '@/features/users/application/ports/user.repository';
import { userQueries } from '@/features/users/composition';
import { useUsersRealtimeSync } from '@/features/users/presentation/hooks/use-users-realtime-sync';
import { toListUsersParams, usersSearchParams } from '@/features/users/presentation/search-params/user.search-params';
import { userColumns } from '@/features/users/presentation/components/users-table/users-table.columns';

const resolve = <T,>(updater: Updater<T>, previous: T): T =>
  updater instanceof Function ? updater(previous) : updater;

export function UsersTable() {
  const [searchParams, setSearchParams] = useQueryStates(usersSearchParams);
  const params = toListUsersParams(searchParams);
  const users = useQuery(userQueries.list(params));
  useUsersRealtimeSync();

  const pagination: PaginationState = { pageIndex: params.page - 1, pageSize: params.pageSize };
  const sorting: SortingState = params.sort ? [{ id: params.sort.field, desc: params.sort.direction === 'desc' }] : [];

  return (
    <section className="space-y-4" aria-labelledby="users-heading">
      <div className="flex items-center justify-between gap-4">
        <h2 id="users-heading" className="text-lg font-semibold">
          Users
        </h2>
        <UsersSearch
          defaultValue={searchParams.search}
          onSearch={(search) => void setSearchParams({ search: search || null, page: null })}
        />
      </div>

      {users.isPending ? (
        <div role="status" aria-label="Loading users" className="h-64 animate-pulse rounded-md bg-muted" />
      ) : users.isError ? (
        <div role="alert" className="flex items-center justify-between rounded-md border border-destructive/50 p-4">
          <p className="text-sm">{toUserMessage(users.error)}</p>
          <Button variant="outline" size="sm" onClick={() => void users.refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <DataTable
          caption="Users"
          data={users.data.items}
          columns={userColumns}
          getRowId={(user) => user.id}
          rowCount={users.data.total}
          isFetching={users.isFetching}
          emptyState={params.search ? `No users match "${params.search}".` : 'No users yet.'}
          pagination={pagination}
          onPaginationChange={(updater) => {
            const next = resolve(updater, pagination);
            void setSearchParams({ page: next.pageIndex + 1, pageSize: next.pageSize });
          }}
          sorting={sorting}
          onSortingChange={(updater) => {
            const [first] = resolve(updater, sorting);
            void setSearchParams({
              sortBy: first && isUserSortField(first.id) ? first.id : null,
              sortDir: first?.desc ? 'desc' : null,
              page: null,
            });
          }}
        />
      )}
    </section>
  );
}

/** Debounced in the event handler: one URL update (and one request) per pause in typing, no effect-driven syncing. */
function UsersSearch({ defaultValue, onSearch }: { defaultValue: string; onSearch: (search: string) => void }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => { clearTimeout(timer.current); }, []);

  return (
    <Input
      type="search"
      aria-label="Search users"
      placeholder="Search by name or email"
      className="max-w-xs"
      defaultValue={defaultValue}
      onChange={(event) => {
        const search = event.target.value.trim();
        clearTimeout(timer.current);
        timer.current = setTimeout(() => { onSearch(search); }, 300);
      }}
    />
  );
}

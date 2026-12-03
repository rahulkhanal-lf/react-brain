import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import type { ListUsersParams } from '@/features/users/application/ports/user.repository';
import type { UserUseCases } from '@/features/users/application/use-cases/user.use-cases';
import type { UserId } from '@/features/users/domain/entities/user.entity';

export const userKeys = {
  all: ['users'] as const,
  lists: () => [...userKeys.all, 'list'] as const,
  list: (params: ListUsersParams) => [...userKeys.lists(), params] as const,
  details: () => [...userKeys.all, 'detail'] as const,
  detail: (id: UserId) => [...userKeys.details(), id] as const,
  current: () => [...userKeys.all, 'current'] as const,
};

/** Built with client use cases in composition.ts and with server use cases in composition.server.ts. */
export const makeUserQueries = (useCases: UserUseCases) => ({
  list: (params: ListUsersParams) =>
    queryOptions({
      queryKey: userKeys.list(params),
      queryFn: ({ signal }) => useCases.listUsers(params, signal),
      placeholderData: keepPreviousData,
    }),

  detail: (id: UserId) =>
    queryOptions({
      queryKey: userKeys.detail(id),
      queryFn: ({ signal }) => useCases.getUser(id, signal),
    }),

  current: () =>
    queryOptions({
      queryKey: userKeys.current(),
      queryFn: ({ signal }) => useCases.getCurrentUser(signal),
      staleTime: 5 * 60_000,
    }),
});

export type UserQueries = ReturnType<typeof makeUserQueries>;

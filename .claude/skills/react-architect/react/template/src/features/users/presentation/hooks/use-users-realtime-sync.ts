import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { Page } from '@/shared/domain/pagination';
import type { User } from '@/features/users/domain/entities/user.entity';
import { userEvents } from '@/features/users/composition';
import { userKeys } from '@/features/users/presentation/queries/user.queries';

/** Realtime events patch or invalidate the Query cache; there is no parallel realtime state. */
export function useUsersRealtimeSync(): void {
  const queryClient = useQueryClient();

  useEffect(
    () =>
      userEvents.subscribe((event) => {
        switch (event.type) {
          case 'user.updated':
            queryClient.setQueryData(userKeys.detail(event.user.id), event.user);
            queryClient.setQueriesData<Page<User>>({ queryKey: userKeys.lists() }, (page) =>
              page && { ...page, items: page.items.map((user) => (user.id === event.user.id ? event.user : user)) },
            );
            return;
          case 'user.created':
            void queryClient.invalidateQueries({ queryKey: userKeys.lists() });
            return;
          case 'user.deleted':
            queryClient.removeQueries({ queryKey: userKeys.detail(event.userId) });
            void queryClient.invalidateQueries({ queryKey: userKeys.lists() });
            return;
          default:
            event satisfies never;
        }
      }),
    [queryClient],
  );
}

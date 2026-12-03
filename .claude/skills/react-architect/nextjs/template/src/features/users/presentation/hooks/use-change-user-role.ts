import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Page } from '@/shared/domain/pagination';
import type { ChangeUserRoleInput } from '@/features/users/application/use-cases/user.use-cases';
import type { User } from '@/features/users/domain/entities/user.entity';
import { userUseCases } from '@/features/users/composition';
import { userKeys } from '@/features/users/presentation/queries/user.queries';

export function useChangeUserRole() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: ChangeUserRoleInput) => userUseCases.changeUserRole(input),

    onMutate: async ({ target, role }) => {
      await queryClient.cancelQueries({ queryKey: userKeys.lists() });
      const snapshots = queryClient.getQueriesData<Page<User>>({ queryKey: userKeys.lists() });
      queryClient.setQueriesData<Page<User>>({ queryKey: userKeys.lists() }, (page) =>
        page && { ...page, items: page.items.map((user) => (user.id === target.id ? { ...user, role } : user)) },
      );
      return { snapshots };
    },

    onError: (_error, _input, context) => {
      context?.snapshots.forEach(([key, data]) => {
        queryClient.setQueryData(key, data);
      });
    },

    onSettled: (_data, _error, { target }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: userKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: userKeys.detail(target.id) }),
      ]),
  });
}

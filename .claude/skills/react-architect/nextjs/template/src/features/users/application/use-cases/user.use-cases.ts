import type { User, UserId, UserRole } from '@/features/users/domain/entities/user.entity';
import { assertCanChangeRole } from '@/features/users/domain/rules/user.rules';
import type { ListUsersParams, UserRepository } from '@/features/users/application/ports/user.repository';

export type ChangeUserRoleInput = {
  actor: User;
  target: User;
  role: UserRole;
};

/** Runs in the browser (BFF adapter) and on the server (upstream adapter): the rule is enforced in both. */
export const makeUserUseCases = (repository: UserRepository) => ({
  listUsers: (params: ListUsersParams, signal?: AbortSignal) => repository.list(params, signal),

  getUser: (id: UserId, signal?: AbortSignal) => repository.getById(id, signal),

  getCurrentUser: (signal?: AbortSignal) => repository.getCurrent(signal),

  changeUserRole: async ({ actor, target, role }: ChangeUserRoleInput): Promise<User> => {
    assertCanChangeRole(actor, target, role);
    return repository.updateRole(target.id, role);
  },
});

export type UserUseCases = ReturnType<typeof makeUserUseCases>;

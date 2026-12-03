'use client';

import { useQuery } from '@tanstack/react-query';
import { toUserMessage } from '@/shared/lib/error-messages';
import { isUserRole, USER_ROLES, type User, type UserRole } from '@/features/users/domain/entities/user.entity';
import { canChangeRole } from '@/features/users/domain/rules/user.rules';
import { userQueries } from '@/features/users/composition';
import { useChangeUserRole } from '@/features/users/presentation/hooks/use-change-user-role';

const ROLE_LABEL = {
  admin: 'Admin',
  member: 'Member',
  viewer: 'Viewer',
} as const satisfies Record<UserRole, string>;

export function UserRoleCell({ user }: { user: User }) {
  const { data: me } = useQuery(userQueries.current());
  const changeRole = useChangeUserRole();
  const editable = me !== undefined && canChangeRole(me, user);

  return (
    <div className="flex flex-col gap-1">
      <select
        aria-label={`Role for ${user.name}`}
        value={user.role}
        disabled={!editable || changeRole.isPending}
        className="h-8 rounded-md border border-input bg-background px-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
        onChange={(event) => {
          const role = event.target.value;
          if (me && isUserRole(role)) changeRole.mutate({ actor: me, target: user, role });
        }}
      >
        {USER_ROLES.map((role) => (
          <option key={role} value={role}>
            {ROLE_LABEL[role]}
          </option>
        ))}
      </select>
      {changeRole.isError ? (
        <p role="alert" className="text-xs text-destructive">
          {toUserMessage(changeRole.error)}
        </p>
      ) : null}
    </div>
  );
}

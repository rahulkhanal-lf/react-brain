import { createColumnHelper } from '@tanstack/react-table';
import { Badge } from '@/shared/ui/badge';
import type { User, UserStatus } from '@/features/users/domain/entities/user.entity';
import { UserRoleCell } from '@/features/users/presentation/components/user-role-cell/user-role-cell';

const STATUS_BADGE = {
  active: { label: 'Active', variant: 'default' },
  invited: { label: 'Invited', variant: 'secondary' },
  suspended: { label: 'Suspended', variant: 'destructive' },
} as const satisfies Record<UserStatus, { label: string; variant: 'default' | 'secondary' | 'destructive' }>;

const dateFormatter = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

const columnHelper = createColumnHelper<User>();

// Module level: stable reference without memoization. Column ids for sortable columns match USER_SORT_FIELDS.
export const userColumns = [
  columnHelper.accessor('name', {
    header: 'Name',
    cell: (info) => <span className="font-medium">{info.getValue()}</span>,
  }),
  columnHelper.accessor('email', { header: 'Email', enableSorting: false }),
  columnHelper.accessor('status', {
    header: 'Status',
    enableSorting: false,
    cell: (info) => {
      const badge = STATUS_BADGE[info.getValue()];
      return <Badge variant={badge.variant}>{badge.label}</Badge>;
    },
  }),
  columnHelper.accessor('role', {
    header: 'Role',
    enableSorting: false,
    cell: (info) => <UserRoleCell user={info.row.original} />,
    meta: { cellClassName: 'w-40' },
  }),
  columnHelper.accessor('createdAt', {
    header: 'Joined',
    cell: (info) => dateFormatter.format(info.getValue()),
  }),
];

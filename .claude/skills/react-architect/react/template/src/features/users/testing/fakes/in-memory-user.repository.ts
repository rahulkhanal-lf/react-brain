import { AppError } from '@/shared/domain/errors';
import type { UserRepository } from '@/features/users/application/ports/user.repository';
import type { User, UserId } from '@/features/users/domain/entities/user.entity';

const compare = (a: string | Date, b: string | Date): number => (a < b ? -1 : a > b ? 1 : 0);

/** A fake that honors the port's contract. Used by use-case tests and by the MSW handlers. */
export function createInMemoryUserRepository(seed: User[] = [], currentUserId?: UserId): UserRepository {
  const users = new Map(seed.map((user) => [user.id, { ...user }]));

  const find = (id: UserId): User => {
    const user = users.get(id);
    if (!user) throw new AppError('NOT_FOUND', `User ${id} not found`, { status: 404 });
    return { ...user };
  };

  return {
    list: ({ page, pageSize, search, sort }) => {
      let items = [...users.values()];
      if (search) {
        const query = search.toLowerCase();
        items = items.filter((u) => u.name.toLowerCase().includes(query) || u.email.toLowerCase().includes(query));
      }
      if (sort) {
        const direction = sort.direction === 'asc' ? 1 : -1;
        items.sort((a, b) => compare(a[sort.field], b[sort.field]) * direction);
      }
      const start = (page - 1) * pageSize;
      return Promise.resolve({ items: items.slice(start, start + pageSize), total: items.length, page, pageSize });
    },

    getById: (id) => Promise.resolve().then(() => find(id)),

    getCurrent: () =>
      Promise.resolve().then(() => {
        const id = currentUserId ?? seed[0]?.id;
        if (!id) throw new AppError('UNAUTHORIZED', 'No current user', { status: 401 });
        return find(id);
      }),

    updateRole: (id, role) =>
      Promise.resolve().then(() => {
        const updated = { ...find(id), role };
        users.set(id, updated);
        return { ...updated };
      }),
  };
}

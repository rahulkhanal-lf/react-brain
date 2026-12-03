import { describe, expect, it } from 'vitest';
import { createInMemoryUserRepository } from '@/features/users/testing/fakes/in-memory-user.repository';
import { buildUser } from '@/features/users/testing/factories/user.factory';
import { makeUserUseCases } from '@/features/users/application/use-cases/user.use-cases';

describe('changeUserRole', () => {
  it('updates the role when an admin changes another user', async () => {
    const actor = buildUser({ role: 'admin' });
    const target = buildUser({ role: 'viewer' });
    const users = makeUserUseCases(createInMemoryUserRepository([actor, target]));

    const updated = await users.changeUserRole({ actor, target, role: 'member' });

    expect(updated.role).toBe('member');
    expect((await users.getUser(target.id)).role).toBe('member');
  });

  it('refuses to let a member change roles and leaves the user untouched', async () => {
    const actor = buildUser({ role: 'member' });
    const target = buildUser({ role: 'viewer' });
    const repository = createInMemoryUserRepository([actor, target]);
    const users = makeUserUseCases(repository);

    await expect(users.changeUserRole({ actor, target, role: 'admin' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await repository.getById(target.id)).role).toBe('viewer');
  });
});

describe('listUsers', () => {
  it('filters by search and paginates', async () => {
    const users = makeUserUseCases(
      createInMemoryUserRepository([
        buildUser({ name: 'Ada Lovelace' }),
        buildUser({ name: 'Grace Hopper' }),
        buildUser({ name: 'Ada Yonath' }),
      ]),
    );

    const page = await users.listUsers({ page: 1, pageSize: 1, search: 'ada' });

    expect(page.total).toBe(2);
    expect(page.items).toHaveLength(1);
  });
});

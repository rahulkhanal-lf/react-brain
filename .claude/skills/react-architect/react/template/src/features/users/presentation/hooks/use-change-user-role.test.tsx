import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { Page } from '@/shared/domain/pagination';
import { server } from '@/shared/testing/msw-server';
import { createTestQueryClient, createWrapper } from '@/shared/testing/render';
import type { User } from '@/features/users/domain/entities/user.entity';
import { buildUser } from '@/features/users/testing/factories/user.factory';
import { userHandlers } from '@/features/users/testing/handlers/user.handlers';
import { userKeys } from '@/features/users/presentation/queries/user.queries';
import { useChangeUserRole } from '@/features/users/presentation/hooks/use-change-user-role';

const params = { page: 1, pageSize: 20 };

function setup(users: User[]) {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData<Page<User>>(userKeys.list(params), { items: users, total: users.length, page: 1, pageSize: 20 });
  const { result } = renderHook(() => useChangeUserRole(), { wrapper: createWrapper({ queryClient }) });
  const cachedRole = (id: string) =>
    queryClient.getQueryData<Page<User>>(userKeys.list(params))?.items.find((u) => u.id === id)?.role;
  return { result, cachedRole };
}

describe('useChangeUserRole', () => {
  it('updates cached lists optimistically and succeeds', async () => {
    const actor = buildUser({ role: 'admin' });
    const target = buildUser({ role: 'viewer' });
    server.use(...userHandlers({ users: [actor, target], me: actor }));
    const { result, cachedRole } = setup([actor, target]);

    act(() => { result.current.mutate({ actor, target, role: 'member' }); });

    await waitFor(() => { expect(cachedRole(target.id)).toBe('member'); });
    await waitFor(() => { expect(result.current.isSuccess).toBe(true); });
  });

  it('rolls back the optimistic update when the server rejects the change', async () => {
    const actor = buildUser({ role: 'admin' });
    const target = buildUser({ role: 'viewer' });
    server.use(
      http.patch('*/api/users/:id/role', () =>
        HttpResponse.json({ error: { code: 'CONFLICT', message: 'Changed by someone else' } }, { status: 409 }),
      ),
    );
    const { result, cachedRole } = setup([actor, target]);

    act(() => { result.current.mutate({ actor, target, role: 'member' }); });

    await waitFor(() => { expect(result.current.isError).toBe(true); });
    expect(result.current.error).toMatchObject({ code: 'CONFLICT' });
    expect(cachedRole(target.id)).toBe('viewer');
  });

  it('enforces the domain rule before calling the API', async () => {
    const actor = buildUser({ role: 'member' });
    const target = buildUser({ role: 'viewer' });
    const { result, cachedRole } = setup([actor, target]);

    act(() => { result.current.mutate({ actor, target, role: 'admin' }); });

    await waitFor(() => { expect(result.current.error).toMatchObject({ code: 'FORBIDDEN' }); });
    expect(cachedRole(target.id)).toBe('viewer'); // rolled back; no request was made (MSW would error on it)
  });
});

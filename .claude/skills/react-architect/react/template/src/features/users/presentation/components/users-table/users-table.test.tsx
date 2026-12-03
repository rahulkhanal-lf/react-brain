import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { fakeRealtimeClient } from '@/shared/testing/fake-websocket-client';
import { server } from '@/shared/testing/msw-server';
import { renderWithProviders } from '@/shared/testing/render';
import { toUserDto } from '@/features/users/infrastructure/mappers/user.mapper';
import { buildUser } from '@/features/users/testing/factories/user.factory';
import { userHandlers } from '@/features/users/testing/handlers/user.handlers';
import { UsersTable } from '@/features/users/presentation/components/users-table/users-table';

const admin = buildUser({ name: 'Ada Admin', role: 'admin' });
const grace = buildUser({ name: 'Grace Hopper', role: 'viewer' });
const linus = buildUser({ name: 'Linus Member', role: 'member' });

describe('UsersTable', () => {
  it('lists users from the API', async () => {
    server.use(...userHandlers({ users: [admin, grace, linus], me: admin }));
    renderWithProviders(<UsersTable />);

    const table = await screen.findByRole('table', { name: 'Users' });
    expect(within(table).getByText('Grace Hopper')).toBeInTheDocument();
    expect(within(table).getAllByRole('row')).toHaveLength(4); // header + 3
  });

  it('lets an admin change another user\'s role', async () => {
    server.use(...userHandlers({ users: [admin, grace], me: admin }));
    const { user } = renderWithProviders(<UsersTable />);

    const roleSelect = await screen.findByRole('combobox', { name: 'Role for Grace Hopper' });
    await waitFor(() => { expect(roleSelect).toBeEnabled(); });
    await user.selectOptions(roleSelect, 'member');

    await waitFor(() => { expect(roleSelect).toHaveValue('member'); });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('does not let a member change roles', async () => {
    server.use(...userHandlers({ users: [linus, grace], me: linus }));
    renderWithProviders(<UsersTable />);

    expect(await screen.findByRole('combobox', { name: 'Role for Grace Hopper' })).toBeDisabled();
  });

  it('searches through the API and writes the search to the URL', async () => {
    const searches: (string | null)[] = [];
    server.use(
      http.get('*/api/users', ({ request }) => {
        searches.push(new URL(request.url).searchParams.get('search'));
      }),
      ...userHandlers({ users: [admin, grace, linus], me: admin }),
    );
    const { user } = renderWithProviders(<UsersTable />);

    await screen.findByText('Grace Hopper');
    await user.type(screen.getByRole('searchbox', { name: 'Search users' }), 'grace');

    await waitFor(() => { expect(screen.queryByText('Linus Member')).not.toBeInTheDocument(); });
    expect(screen.getByText('Grace Hopper')).toBeInTheDocument();
    expect(searches).toEqual([null, 'grace']); // debounced: one request for the whole word
  });

  it('shows a friendly error with a retry when loading fails', async () => {
    server.use(
      http.get('*/api/users', () => HttpResponse.json({ error: { code: 'SERVER', message: 'db exploded' } }, { status: 502 })),
      ...userHandlers({ users: [admin], me: admin }),
    );
    renderWithProviders(<UsersTable />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Something went wrong on our side');
    expect(alert).not.toHaveTextContent('db exploded');
    expect(within(alert).getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('applies realtime updates to the visible rows', async () => {
    server.use(...userHandlers({ users: [admin, grace], me: admin }));
    renderWithProviders(<UsersTable />);
    await screen.findByText('Grace Hopper');

    act(() => {
      fakeRealtimeClient.emit({ topic: 'users', type: 'user.updated', payload: toUserDto({ ...grace, name: 'Grace B. Hopper' }) });
    });

    expect(await screen.findByText('Grace B. Hopper')).toBeInTheDocument();
  });
});

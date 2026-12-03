import { render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { AppProviders } from '@/app/providers/app-providers';
import { createRoutes } from '@/app/router/router';
import { buildUser } from '@/features/users/testing/factories/user.factory';
import { userHandlers } from '@/features/users/testing/handlers/user.handlers';
import { server } from '@/shared/testing/msw-server';
import { createTestQueryClient } from '@/shared/testing/render';

// Integration test of the real app shell: routes, loaders, guards, providers and the users feature.
function renderApp(path: string) {
  const queryClient = createTestQueryClient();
  const router = createMemoryRouter(createRoutes(queryClient), { initialEntries: [path] });
  render(
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return router;
}

describe('app router', () => {
  it('redirects / to /users and renders the prefetched users page', async () => {
    server.use(...userHandlers({ users: [buildUser({ name: 'Ada Admin', role: 'admin' }), buildUser({ name: 'Grace Hopper' })] }));
    const router = renderApp('/');

    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/users');
  });

  it('sends unauthenticated users to /login with a returnTo', async () => {
    server.use(
      http.get('*/api/users/me', () => HttpResponse.json({ error: { code: 'UNAUTHORIZED', message: 'x' } }, { status: 401 })),
    );
    const router = renderApp('/users?page=2');

    await waitFor(() => { expect(router.state.location.pathname).toBe('/login'); });
    expect(router.state.location.search).toBe(`?returnTo=${encodeURIComponent('/users?page=2')}`);
  });
});

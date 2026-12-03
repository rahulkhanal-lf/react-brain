import type { QueryClient } from '@tanstack/react-query';
import { createBrowserRouter, redirect, type RouteObject } from 'react-router';
import { AppLayout } from '@/app/layouts/app-layout';
import { RouterProviders } from '@/app/providers/app-providers';
import { createRequireUser } from '@/app/router/require-user';
import { RouteError } from '@/app/router/route-error';

// Routes are thin: each route module wires a loader (prefetch into the Query cache) to feature components.
// The QueryClient is injected so loaders and components share one cache (and tests can pass their own).
// Route modules are lazy, so every page is its own chunk.
export const createRoutes = (queryClient: QueryClient): RouteObject[] => [
  {
    Component: RouterProviders,
    ErrorBoundary: RouteError,
    children: [
      {
        path: '/',
        Component: AppLayout,
        loader: createRequireUser(queryClient),
        children: [
          { index: true, loader: () => redirect('/users') },
          {
            path: 'users',
            lazy: async () => {
              const route = await import('@/app/routes/users.route');
              return { loader: route.createUsersLoader(queryClient), Component: route.Component };
            },
          },
        ],
      },
      { path: '/login', lazy: () => import('@/app/routes/login.route') },
    ],
  },
];

export const createAppRouter = (queryClient: QueryClient) => createBrowserRouter(createRoutes(queryClient));

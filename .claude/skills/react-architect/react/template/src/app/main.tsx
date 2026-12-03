import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { AppProviders } from '@/app/providers/app-providers';
import { createAppRouter } from '@/app/router/router';
import { makeQueryClient } from '@/shared/lib/query-client';
import '@/app/styles/globals.css';

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element in index.html');

// Composition root of the whole SPA: one QueryClient shared by route loaders and components.
const queryClient = makeQueryClient();
const router = createAppRouter(queryClient);

createRoot(container).render(
  <StrictMode>
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>
  </StrictMode>,
);

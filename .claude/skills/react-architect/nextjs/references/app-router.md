# Next.js App Router: pages, layouts, server/client split, caching

Check the installed version first. Next.js 15+ makes `params`, `searchParams`, `cookies()` and `headers()` async and stops caching `fetch` by default. Next.js 16 renames `middleware.ts` to `proxy.ts` and adds Cache Components (`'use cache'`, `cacheLife`, `cacheTag`) behind the `cacheComponents` flag. When unsure about an API, read `node_modules/next/dist/docs/` if it exists, or the docs for the installed version.

## `app/` is routing only

`page.tsx`, `layout.tsx` and `route.ts` stay thin. They:

1. read and validate params and search params
2. call a feature's server API (prefetch, or a use case)
3. render feature components, or return the BFF response

Business logic, fetch calls and JSX longer than a screen belong in the feature.

## Route groups by audience

```
app/
├── (marketing)/     # PUBLIC: SSR/SSG, SEO metadata, in the sitemap
├── (auth)/          # login/register: public but noindex
├── (dashboard)/     # PRIVATE: noindex, auth-gated, client-heavy is fine
└── api/             # BFF
```

```tsx
// app/(dashboard)/layout.tsx
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) redirect('/login');
  return <DashboardShell>{children}</DashboardShell>;
}
```

The layout check is a UX redirect, not security. **Every** BFF route handler, Server Action and data access must check auth again, because layouts don't re-run on client navigation, and route handlers and actions are public endpoints.

## Server vs client components

- Server Components are the default. Add `'use client'` only to the component that needs state, effects, event handlers or browser APIs. Push it down to the leaves: a page can be a Server Component that renders a client `<UsersTable>`.
- Props from server to client must be serializable: plain objects, arrays, `Date`, `Map`, `Set`, promises. Functions are not allowed, except Server Actions.
- Mark server modules with `import 'server-only'` (session, upstream client, env, `composition.server.ts`, upstream repositories, the feature's `server.ts`). Importing one into client code then fails the build.
- **You can't dot into a client module from a Server Component.** `Stepper.Root` breaks when `Stepper` is an object exported from a `'use client'` file. Export compound parts as flat named exports (`StepperRoot`, `StepperItem`), shadcn-style.
- Lazy-load heavy client widgets with `next/dynamic`. Use `next/image` for images and `next/font` for fonts.
- Providers (`QueryClientProvider`, `NuqsAdapter`, Redux `StoreProvider`, theme) go in a `'use client'` `app/providers.tsx`, rendered by the layout.

## Data: prefetch on the server, hydrate into TanStack Query

```tsx
// app/(dashboard)/users/page.tsx
import { dehydrate, HydrationBoundary, noop } from '@tanstack/react-query';
import type { SearchParams } from 'nuqs/server';
import { loadUsersSearchParams, toListUsersParams, UsersTable } from '@/features/users';
import { getServerUserQueries } from '@/features/users/server';
import { getQueryClient } from '@/shared/lib/query-client';

export default async function UsersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = toListUsersParams(loadUsersSearchParams(await searchParams));
  const queryClient = getQueryClient();
  const userQueries = await getServerUserQueries();
  await Promise.all([
    queryClient.query(userQueries.list(params)).catch(noop), // older 5.x: prefetchQuery(...)
    queryClient.query(userQueries.current()).catch(noop),
  ]);
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <UsersTable />
    </HydrationBoundary>
  );
}
```

- On the server, the query factory is built from **upstream adapters** (`composition.server.ts`), so the server never calls its own `/api`. The client uses the BFF adapters. Both share `userKeys`, so the cache keys match.
- **Never `fetch('/api/...')` from a Server Component.** It's an extra network hop, it has no cookies, and it doesn't work at build time. Call the server use case directly.
- To stream instead of block: skip the `await`, start the prefetch with `shouldDehydrateQuery` including pending queries (already set in `getQueryClient`), and have the client use `useSuspenseQuery` inside `<Suspense>`.
- Server-only pages (marketing, no client interactivity) can just `await` the server use case and render, without Query.
- Deduplicate per-request server reads with React `cache()`, as `getServerUserUseCases` does.

## Mutations: Route Handler + useMutation, or Server Actions?

| Use… | When |
|---|---|
| **BFF route handler + `useMutation`** (default for dashboards) | Data is in TanStack Query; you want optimistic updates, retries and cache invalidation; the endpoint may also be used by other clients |
| **Server Action** | Public forms that must work without JavaScript, simple forms in mostly-server pages, revalidating server-rendered content |

Server Action rules:

- Treat every action as a public POST endpoint. Validate input with Zod, check authentication **and** authorization, and rate-limit sensitive actions.
- Return a discriminated `ActionResult` (`{ ok: true, data } | { ok: false, error: { code, message, fieldErrors? } }`). Don't throw for expected failures.
- Call the same server use cases as the BFF. Actions are another entry point into the application layer, not a place for logic.
- After success, `revalidatePath`/`revalidateTag` for server-rendered data. If the client also caches the data in Query, invalidate those keys on the client.

## Caching and rendering

- **Dashboards** are dynamic by nature (cookies, per-user data). Don't fight it.
- **Public content** is static or ISR wherever possible: `generateStaticParams` + `export const revalidate = 3600`, or tag-based revalidation (`revalidateTag('products')`) from a CMS webhook route handler.
- With Cache Components on (Next.js 16+), mark cacheable functions or components with `'use cache'` + `cacheLife('hours')` + `cacheTag('products')`. Dynamic data (cookies, headers) must be read outside cached scopes and passed in.
- Every route needs `loading.tsx` (or `<Suspense>` with a skeleton), an `error.tsx` (`'use client'`, with a retry), and `not-found.tsx` where resources can be missing. Call `notFound()` when a use case throws `AppError('NOT_FOUND')`.

## proxy.ts (middleware.ts before 16)

Use it for cheap, optimistic work at the edge: redirect requests without a session cookie away from `(dashboard)`, locale negotiation, security headers, A/B rewrites. Don't do database or upstream calls in it, and don't treat it as authorization.

## Environment and config

- Server secrets have no prefix and are read only from `server/env.ts`. `NEXT_PUBLIC_*` values end up in the client bundle, so never put secrets there.
- Validate env with Zod at module load (see `typescript.md`).
- `next.config.ts`: `images.remotePatterns` (no wildcard hosts), security headers (CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`), `typedRoutes: true` when available.

## SEO

Public routes need metadata, a sitemap entry, robots rules and structured data. See `seo.md`. Dashboards get `noindex` and stay out of the sitemap.

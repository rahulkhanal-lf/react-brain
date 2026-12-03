# Anti-patterns → Fixes (Next.js)

Use this as a review checklist. Each item is a real failure mode, with the fix.

## Architecture

**Fetch in a component**
```tsx
// ❌
useEffect(() => { fetch('/api/users').then((r) => r.json()).then(setUsers); }, []);
// ✅
const { data } = useQuery(userQueries.list(params));
```

**UI consuming wire format**
```tsx
// ❌ snake_case and ISO strings leak into components
<td>{user.full_name}</td><td>{new Date(user.created_at).toLocaleDateString()}</td>
// ✅ the mapper produced a domain User
<td>{user.name}</td><td>{formatDate(user.createdAt)}</td>
```

**Business rule in a component**
```tsx
// ❌ the rule lives (and drifts) in the UI
<Button disabled={me.role !== 'admin' || me.id === row.id}>
// ✅ one rule, used by the UI, the use case and the BFF
<Button disabled={!canChangeRole(me, row)}>
```

**Deep cross-feature import**
```ts
// ❌ from another feature or from app/
import { toUser } from '@/features/users/infrastructure/mappers/user.mapper';
// ✅ only what the public API exposes
import { UsersTable, userKeys } from '@/features/users';
```

**Presentation importing an adapter**
```ts
// ❌
import { createUserHttpRepository } from '@/features/users/infrastructure/repositories/user.http-repository';
// ✅
import { userUseCases } from '@/features/users/composition';
```

**Relative imports**
```ts
// ❌
import { userKeys } from '../../queries/user.queries';
// ✅
import { userKeys } from '@/features/users/presentation/queries/user.queries';
```

**Files dumped in a layer's root**
```
❌ features/users/infrastructure/user.mapper.ts
✅ features/users/infrastructure/mappers/user.mapper.ts
```

**Framework code in domain or application**
```ts
// ❌ domain/entities/user.entity.ts
import { useQuery } from '@tanstack/react-query';
```

## Types and schemas

- ❌ `const data = (await res.json()) as User` → ✅ parse with the DTO schema in the HTTP client, then map.
- ❌ A hand-written `type UserDto = {...}` next to `userDtoSchema` → ✅ `z.infer<typeof userDtoSchema>`.
- ❌ `any`, `@ts-ignore`, `!` to silence errors → ✅ narrow, validate, or fix the type. `@ts-expect-error` only with a reason and a linked issue.
- ❌ `{ isLoading: boolean; isError: boolean; data?: T }` hand-rolled state → ✅ a discriminated union, or simply TanStack Query's state.
- ❌ `enum Role { Admin = 'admin' }` → ✅ `const USER_ROLES = [...] as const`.

## Hooks

- ❌ An effect that sets derived state → ✅ compute during render.
- ❌ `useEffect(() => { if (submitted) post(); }, [submitted])` → ✅ post in the submit handler.
- ❌ `// eslint-disable-next-line react-hooks/exhaustive-deps` → ✅ restructure: move the value into the effect, use a functional update, or use `useEffectEvent`.
- ❌ An effect with no cleanup for a subscription, listener or timer → ✅ return the unsubscribe.
- ❌ `useState(props.user)` to "initialize" from props, then wondering why it doesn't update → ✅ use the prop directly, or `key={user.id}` to reset.
- ❌ `useMemo` and `useCallback` everywhere "for performance" (or at all with React Compiler) → ✅ only per `react-hooks.md`.
- ❌ A component defined inside another component → ✅ hoist it to module scope.
- ❌ `key={index}` on a reorderable list → ✅ `key={item.id}`.

## TanStack Query

- ❌ `queryKey: ['users']` while `queryFn` uses `page` and `search` → ✅ every input in the key (`userKeys.list(params)`).
- ❌ `onSuccess: (data) => setLocalUsers(data)` (copying into state) → ✅ read from the query.
- ❌ Inline key arrays repeated across files → ✅ a key factory per feature.
- ❌ `refetch()` after a mutation in one component → ✅ `invalidateQueries` by key hierarchy in the mutation hook.
- ❌ Optimistic update without cancel, snapshot and rollback → ✅ the full `onMutate`/`onError`/`onSettled` pattern.
- ❌ `new QueryClient()` inside a component body → ✅ `getQueryClient()` (a browser singleton, a new one per request on the server).
- ❌ Ignoring `signal` → ✅ pass `({ signal })` through the use case to the HTTP client.

## Next.js

- ❌ `react-router`, `import.meta.env` or `VITE_*` variables → ✅ Next.js routing and `process.env` via `server/env.ts` / `client-env.ts`.

- ❌ `fetch('http://localhost:3000/api/users')` from a Server Component → ✅ call the server use case directly.
- ❌ `'use client'` at the top of a page or layout to make one button interactive → ✅ extract the interactive leaf.
- ❌ An upstream URL or token in a client component, or in a `NEXT_PUBLIC_*` variable → ✅ BFF + `server-only`.
- ❌ An access token in `localStorage` → ✅ an encrypted httpOnly cookie session.
- ❌ `app/api/[...path]` blindly proxying upstream → ✅ explicit, validated BFF endpoints.
- ❌ Auth checked only in a layout or `proxy.ts` → ✅ also in every route handler, action and use case.
- ❌ A module-level Redux or Zustand store → ✅ create the store per request in a client provider.
- ❌ `export const Stepper = { Root, Item }` used from a Server Component → ✅ flat named exports.
- ❌ SEO metadata on dashboard pages, or dashboards in the sitemap → ✅ `noindex` dashboard layout; sitemap lists public routes only.
- ❌ Public content rendered only after client-side fetch → ✅ server-render it, and use static rendering or ISR where possible.
- ❌ Preview deployments indexable → ✅ `robots.ts` disallows everything outside production.

## State

- ❌ Server data in Redux or Zustand → ✅ TanStack Query.
- ❌ Filters and pagination in `useState` (lost on refresh, not shareable) → ✅ nuqs URL state.
- ❌ One giant global Context holding everything → ✅ server state in Query, URL state in nuqs, and small scoped contexts or a store with selectors for the rest.
- ❌ Adding Zustand to a Redux app, or the reverse → ✅ use the existing store.
- ❌ Redux setter actions (`setUsers`, `setLoading`) → ✅ event-named actions; loading state comes from Query.

## UI

- ❌ `bg-[#2563eb]`, `bg-blue-600` in feature code → ✅ token classes (`bg-primary`).
- ❌ `className={'btn ' + (active ? 'bg-primary' : '')}` → ✅ `cn('…', active && 'bg-primary', className)`.
- ❌ Wrapping shadcn `Button` in `AppButton` to change styles → ✅ add a variant to `buttonVariants`.
- ❌ `<div onClick>` as a button → ✅ `<button>` (or `Button`), keyboard-accessible by default.
- ❌ Rendering 10,000 rows → ✅ server pagination or TanStack Virtual.
- ❌ New columns array every render → ✅ module-level or memoized columns.

## Testing

- ❌ Mocking `useQuery` or the HTTP client in component tests → ✅ MSW at the network layer.
- ❌ `getByTestId` everywhere → ✅ `getByRole` with an accessible name.
- ❌ `await new Promise((r) => setTimeout(r, 500))` → ✅ `findBy*` or `waitFor`.
- ❌ Snapshotting whole component trees → ✅ assert on visible behavior.
- ❌ A shared `QueryClient` across tests (cache bleed) → ✅ a fresh client per test via `renderWithProviders`.
- ❌ Fixing a bug without a regression test → ✅ a failing test first.

## Process

- ❌ `git commit --no-verify` → ✅ fix what the hook found.
- ❌ Reporting "done" without running typecheck, lint and tests → ✅ the verification gate in `SKILL.md`.
- ❌ Half-migrating an existing codebase to this structure as a side effect of a small task → ✅ follow local conventions and propose the migration separately.

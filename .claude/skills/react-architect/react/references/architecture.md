# Clean Architecture and Feature Modules: React (Vite SPA)

This track is for a client-rendered React app built with Vite and React Router. The browser calls the backend API directly. There is no server code in this project. The complete, verified project is in `react/template/`.

## The dependency rule

```
            ┌──────────────────────────────────────────────┐
            │ presentation  (components, hooks, queries)   │
            │   ┌──────────────────────────────────────┐   │
            │   │ infrastructure  (DTOs, adapters)     │   │
            │   │   ┌──────────────────────────────┐   │   │
            │   │   │ application (ports, use cases)│   │   │
            │   │   │   ┌──────────────────────┐   │   │   │
            │   │   │   │ domain (entities,    │   │   │   │
            │   │   │   │ rules, events)       │   │   │   │
            │   │   │   └──────────────────────┘   │   │   │
            │   │   └──────────────────────────────┘   │   │
            │   └──────────────────────────────────────┘   │
            └──────────────────────────────────────────────┘
   Source dependencies point inward. Inner layers never know outer ones exist.
   composition.ts wires infrastructure into application for presentation.
```

Presentation and infrastructure are both outer layers. Presentation never imports infrastructure; it receives use cases from the feature's composition root. That is what lets the same component run against the real API, an in-memory fake in tests, or a mock in Storybook.

## Project layout

```
index.html                     # loads /src/app/main.tsx
vite.config.ts                 # Vite + Vitest, '@' alias, Tailwind plugin
package.json                   # "sideEffects": ["*.css"]
src/
├── app/                       # app shell: entry, providers, router, layouts, thin route modules
├── features/<feature>/        # one clean-architecture module per business capability
└── shared/                    # feature-agnostic building blocks
```

## Layers and their role folders

**Every layer is split into role folders. Never put files directly in a layer's root.** (The architecture check reports this as `layer-subfolder`.)

| Layer | Role folders | May import | Must not import |
|---|---|---|---|
| `domain/` | `entities/` (types, branded IDs, constants, guards), `rules/` (business rules as pure functions), `events/` (domain events), `value-objects/`, `errors/` | the same feature's `domain/`, `@/shared/domain`, `zod` | React, React Router, TanStack, HTTP, every other layer |
| `application/` | `ports/` (interfaces the outside world implements: repositories, event sources, storage), `use-cases/` | `domain/`, the same feature's `application/`, `@/shared/domain` | React, React Router, TanStack, `fetch`, `infrastructure/` |
| `infrastructure/` | `dtos/` (Zod wire schemas of the backend API), `mappers/`, `repositories/` (HTTP adapters), `realtime/` (WebSocket/SSE adapters), `storage/` (localStorage adapters) | `domain/`, `application/`, `@/shared/domain`, `@/shared/infrastructure`, IO libraries | React, `presentation/` |
| `presentation/` | `components/<component>/` (one folder per component: component, columns, sub-parts, test), `hooks/`, `queries/` (key factory + `queryOptions`), `search-params/` (nuqs parsers), `stores/` (Zustand/Redux slices), `forms/` (form schemas) | `domain/`, `application/`, its own `presentation/`, the feature's `composition.ts`, `@/shared/ui`, `@/shared/lib`, `@/shared/hooks`, other features' public API | any `infrastructure/` |
| `testing/` | `factories/`, `fakes/` (in-memory port implementations), `handlers/` (MSW) | anything in the feature (test-only code) | must never be imported by non-test code |

Feature-root files (the only files allowed directly in `features/<name>/`):

| File | Purpose |
|---|---|
| `composition.ts` | The feature's composition root: builds HTTP and realtime adapters, injects them into use cases, builds the Query factories. May import everything in the feature plus `@/shared/infrastructure`. |
| `index.ts` | The public API |

**Where do business rules go?** Into `domain/rules/` as pure functions (`canChangeRole(actor, target)`). Use cases call them to enforce the rule. Presentation calls them for UX, for example to disable a button. The backend still enforces its own authorization; the frontend rule is for correctness and UX.

**Where do TanStack Query options go?** Into `presentation/queries/<entity>.queries.ts` as a factory that takes the use cases: `makeUserQueries(useCases)`. `composition.ts` builds it with the HTTP adapters; tests can build it with a fake. Route loaders and components use the same factory, so their Query keys match.

## Imports: always from the root alias

Every internal import starts at `@/`, the `src/` root, even inside the same feature or folder. Relative paths (`./x`, `../../x`) are not allowed anywhere, including tests and `vi.mock(...)`.

```ts
// ❌
import { toUser } from '../../infrastructure/mappers/user.mapper';
import { userColumns } from './users-table.columns';

// ✅
import { toUser } from '@/features/users/infrastructure/mappers/user.mapper';
import { userColumns } from '@/features/users/presentation/components/users-table/users-table.columns';
```

Why: an import tells you exactly which layer and feature it reaches into, so violations are obvious in review. Files can move without breaking their neighbors. Search and replace works across the codebase.

Configuration:

- `tsconfig.json`: `"paths": { "@/*": ["./src/*"] }`
- `vite.config.ts`: `resolve.alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) }` (Vitest reads the same config)
- Enforcement: ESLint `no-restricted-syntax` (see `tooling.md`) and `scripts/check-architecture.mjs` (`relative-import`)

## The feature module

```
src/features/users/
├── domain/
│   ├── entities/user.entity.ts             # User, UserId (branded), USER_ROLES, isUserRole
│   ├── rules/user.rules.ts                 # canChangeRole, assertCanChangeRole
│   ├── rules/user.rules.test.ts
│   └── events/user.events.ts               # UserEvent union
├── application/
│   ├── ports/user.repository.ts            # UserRepository + ListUsersParams
│   ├── ports/user-events.source.ts         # UserEventsSource
│   └── use-cases/user.use-cases.ts         # makeUserUseCases(repository) (+ .test.ts)
├── infrastructure/
│   ├── dtos/user.dto.ts                    # the backend API's wire contract (Zod)
│   ├── mappers/user.mapper.ts              # DTO ↔ domain
│   ├── repositories/user.http-repository.ts # HTTP adapter (+ .test.ts)
│   └── realtime/user.realtime-source.ts    # WebSocket adapter
├── presentation/
│   ├── components/users-table/             # users-table.tsx, .columns.tsx, .test.tsx
│   ├── components/user-role-cell/user-role-cell.tsx
│   ├── hooks/use-change-user-role.ts       # (+ .test.tsx)
│   ├── hooks/use-users-realtime-sync.ts
│   ├── queries/user.queries.ts             # userKeys + makeUserQueries
│   └── search-params/user.search-params.ts # nuqs parsers (shared by route loader and component)
├── testing/
│   ├── factories/user.factory.ts
│   ├── fakes/in-memory-user.repository.ts
│   └── handlers/user.handlers.ts           # MSW, backed by the fake
├── composition.ts
└── index.ts
```

## Shared folders

```
src/shared/
├── domain/            # errors.ts (AppError), brand.ts, pagination.ts
├── infrastructure/
│   ├── http/          # http-client.ts, api-client.ts (base URL from VITE_API_URL, credentials: 'include')
│   ├── realtime/      # websocket-client.ts, sse-client.ts, realtime-client.ts
│   └── env/           # client-env.ts (Zod-validated import.meta.env)
├── ui/                # shadcn primitives + generic composites (data-table, virtual-table, stepper)
├── lib/               # cn, query-client, create-strict-context, error-messages
├── hooks/             # generic hooks
├── testing/           # render helpers, MSW server, fakes
└── types/             # *.d.ts module augmentation only
```

`shared/` never imports from `features/`. Code moves to `shared/` only when two or more features use it **and** it is free of domain knowledge.

## The app shell (`src/app/`)

`src/app/` is the app's composition root: entry point, providers, router, layouts and thin route modules.

```
src/app/
├── main.tsx                    # makeQueryClient() + createAppRouter(queryClient), renders <AppProviders><RouterProvider/>
├── providers/app-providers.tsx # AppProviders (QueryClientProvider) + RouterProviders (NuqsAdapter, inside the router)
├── router/
│   ├── router.tsx              # createRoutes(queryClient) / createAppRouter(queryClient)
│   ├── require-user.ts         # auth guard loader → redirect('/login?returnTo=…') on 401
│   ├── route-error.tsx         # route ErrorBoundary, messages by AppError code
│   └── router.test.tsx         # integration test of the real route tree
├── layouts/app-layout.tsx      # nav + <Outlet/> + navigation progress
├── routes/                     # one lazy module per page: loader + Component, nothing else
│   ├── users.route.tsx
│   └── login.route.tsx
└── styles/globals.css          # Tailwind + shadcn tokens
```

Rules:

1. **Route modules are thin and lazy.** Each exports a `loader` factory and a `Component` that renders feature components from the feature's public API. Business logic and data access never live in `app/`. Route modules are the only files besides `main.tsx` that use a default-style export convention (`Component`, `loader`) required by React Router's `lazy`.
2. **Inject the QueryClient into routes.** `createRoutes(queryClient)` builds loaders that close over the same client the providers use, so loader prefetches and component queries share one cache, and tests can pass a fresh client. Never import a module-level QueryClient into a loader.
3. **Loaders prefetch into TanStack Query.** `await queryClient.query(userQueries.list(params)).catch(noop)` (use `prefetchQuery` on older TanStack Query 5.x). The component then reads the cache with `useQuery`. Data loads in parallel with the route chunk, with no waterfall. Loaders return `null`; don't pass data through `useLoaderData`.
4. **Use the same search-param parsers in loader and component.** `loadUsersSearchParams(request.url)` → `toListUsersParams` gives the same Query key that `useQueryStates` produces in the component.
5. **Guards are loaders.** `createRequireUser(queryClient)` loads the current user and throws `redirect('/login?returnTo=…')` on `UNAUTHORIZED`. They're UX only; the API still authorizes every request.
6. **Providers needing router context render inside the router.** nuqs's React Router adapter calls `useNavigate`, so it goes in a root layout route (`RouterProviders`), not around `<RouterProvider>`.
7. **Auth:** the API sets an httpOnly session cookie; `apiClient` uses `credentials: 'include'` (with CORS credentials allowed on the API). Never store tokens in `localStorage` or `sessionStorage`. If the API only issues bearer tokens, keep the access token in memory and refresh it through an httpOnly refresh cookie.
8. **Env:** `shared/infrastructure/env/client-env.ts` validates `import.meta.env` with Zod at module load. Every `VITE_*` value ends up in the bundle, so never put secrets there. Add `"vite/client"` to tsconfig `types`.

   ```ts
   export const clientEnv = z.object({ VITE_API_URL: z.url() }).parse(import.meta.env);
   ```

9. **Code splitting:** every page is a lazy route. Set `"sideEffects": ["*.css"]` in `package.json` so the bundler can drop unused re-exports of feature `index.ts` files. In the template this moved the whole table UI out of the main chunk into the lazy route chunk (main bundle 557 KB → 483 KB). Lazy-load heavy widgets inside a page with `React.lazy` + `<Suspense>`.
10. **SEO:** a client-rendered app is not suitable for pages that must rank in search. Keep this track for authenticated apps and internal tools. Set `<meta name="robots" content="noindex">` in `index.html` when the app is private.
11. **Router version:** the template targets React Router 7 data routers. TanStack Router is an equally good fit with the same structure (route `loader` + `queryClient` in router context); use nuqs's `tanstack-router` adapter. For React Router 8, check its migration guide first.

## Public API rules

- `index.ts` lists explicit named exports. Never use `export *`; the public API should be a deliberate, reviewable list.
- Export what other modules need: feature components, hooks, domain types and rules, `userKeys` (so other features can invalidate), `userQueries` (for route loaders), and search-param parsers.
- Never export adapters, DTOs or mappers from `index.ts`.
- `app/` files and other features import only `@/features/<name>`. Tests may additionally import another feature's `testing/` helpers.

## Cross-feature dependencies

- The feature dependency graph must be acyclic. If `orders` needs `users` and `users` needs `orders`, extract the shared concept to `shared/domain` or into a new feature.
- `domain/` and `application/` never import other features. Shared concepts such as `Money` or `Page<T>` belong in `shared/domain`.
- One feature invalidates another's cache through the exported key factory: `queryClient.invalidateQueries({ queryKey: userKeys.all })`.
- Pages that compose several features do it in a route module in `app/routes/`, never by making one feature reach into another's internals.

## Proportional ceremony

The layers and role folders are mandatory, but the ceremony should match the problem:

- Every feature has all four layers, even when a use case is a single line that passes through to the repository. The uniform shape is what lets agents and people navigate any feature instantly.
- Keep use cases together in `use-cases/<entity>.use-cases.ts` while the file stays small (about 150 lines). Then split into one file per use case in the same folder (`use-cases/change-user-role.use-case.ts`).
- Use factory functions and closures (`makeUserUseCases(repo)`), not classes or DI containers.
- Define interfaces only for **ports** (IO boundaries).
- Only create the role folders a feature needs. A feature without realtime has no `infrastructure/realtime/`.

## Naming conventions

| Thing | Convention | Example |
|---|---|---|
| Files | kebab-case, `<subject>.<role>.ts` | `user.entity.ts`, `user.rules.ts`, `user.http-repository.ts` |
| Component folders | kebab-case, one per component | `components/users-table/users-table.tsx` |
| Components | PascalCase export | `UsersTable` |
| Hooks | `use-` file, `use` prefix | `hooks/use-change-user-role.ts` |
| Ports | noun | `UserRepository`, `UserEventsSource` |
| Adapters | `create<Thing><Transport>` | `createUserHttpRepository(http)` |
| Use case factory | `make<Feature>UseCases` | `makeUserUseCases(repo)` |
| Query factory | `make<Entity>Queries` + `<entity>Keys` | `makeUserQueries`, `userKeys` |
| Zod schemas | camelCase + `Schema` | `userDtoSchema` |
| Inferred types | PascalCase | `type UserDto = z.infer<typeof userDtoSchema>` |
| Tests | colocated `*.test.ts(x)` next to the file | `rules/user.rules.test.ts` |
| Route modules | `<page>.route.tsx` | `routes/users.route.tsx` |

## Checklist: adding a feature

1. `domain/entities/<entity>.entity.ts`: types, branded ID, constants (`as const`), guards. `domain/rules/<entity>.rules.ts`: business rules.
2. `application/ports/<entity>.repository.ts`: the port and its parameter types. `application/use-cases/<entity>.use-cases.ts`: `make<Feature>UseCases`.
3. `infrastructure/dtos/`, `mappers/`, `repositories/<entity>.http-repository.ts`.
4. `composition.ts`.
5. `presentation/queries/`, `search-params/`, `hooks/`, `components/<component>/`.
6. `index.ts`.
7. `testing/factories/`, `testing/fakes/`, `testing/handlers/`.
8. Tests: domain rules, use cases with the fake, mapper and adapter with MSW, components with MSW.
9. App shell: `app/routes/<page>.route.tsx` (loader + `Component`) and an entry in `router.tsx`, with a router test if it adds a guard or redirect.
10. Run `scripts/check-architecture.mjs src`.

## Enforcement

- `scripts/check-architecture.mjs src` (in this skill) checks role sub-folders, `@/`-only imports, layer direction, framework-free domain and application layers, cross-feature imports only through the public API, `shared → features` imports, and that no Next.js-only files or directives (`server.ts`, `composition.server.ts`, `src/server/`, `'use client'`, `next/*` imports) crept into this project. Run it after every structural change.
- ESLint (`tooling.md`) flags relative imports and layer violations in the editor.

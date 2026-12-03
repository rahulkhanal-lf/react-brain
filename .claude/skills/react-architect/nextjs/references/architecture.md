# Clean Architecture and Feature Modules: Next.js (App Router)

This track is for a Next.js App Router project. The browser talks only to this app's own BFF (`app/api/*`); the BFF and Server Components call the upstream services. The complete, verified project is in `nextjs/template/`.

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

Presentation and infrastructure are both outer layers. Presentation never imports infrastructure; it receives use cases from the composition root. That is what lets the same use cases run against the BFF (in the browser), the upstream API (on the server), an in-memory fake in tests, or a mock in Storybook.

## Layers and their role folders

**Every layer is split into role folders. Never put files directly in a layer's root.** (The architecture check reports this as `layer-subfolder`.)

| Layer | Role folders | May import | Must not import |
|---|---|---|---|
| `domain/` | `entities/` (types, branded IDs, constants, guards), `rules/` (business rules as pure functions), `events/` (domain events), `value-objects/`, `errors/` | the same feature's `domain/`, `@/shared/domain`, `zod` | React, Next.js, TanStack, HTTP, every other layer |
| `application/` | `ports/` (interfaces the outside world implements: repositories, event sources, storage), `use-cases/` | `domain/`, the same feature's `application/`, `@/shared/domain` | React, Next, TanStack, `fetch`, `infrastructure/` |
| `infrastructure/` | `dtos/` (Zod wire schemas), `mappers/`, `repositories/` (HTTP and upstream adapters), `realtime/` (WebSocket/SSE adapters), `storage/` | `domain/`, `application/`, `@/shared/domain`, `@/shared/infrastructure`, IO libraries | React, `presentation/` |
| `presentation/` | `components/<component>/` (one folder per component: component, columns, sub-parts, test), `hooks/`, `queries/` (key factory + `queryOptions`), `search-params/` (nuqs parsers), `stores/` (Zustand/Redux slices), `forms/` (form schemas) | `domain/`, `application/`, its own `presentation/`, the feature's `composition.ts`, `@/shared/ui`, `@/shared/lib`, `@/shared/hooks`, other features' public API | any `infrastructure/`, `@/server/*`, `composition.server.ts` |
| `testing/` | `factories/`, `fakes/` (in-memory port implementations), `handlers/` (MSW) | anything in the feature (test-only code) | must never be imported by non-test code |

Feature-root files (the only files allowed directly in `features/<name>/`):

| File | Purpose |
|---|---|
| `composition.ts` | Browser composition root (BFF adapters): builds adapters, injects them into use cases, builds Query factories. May import everything in the feature plus `@/shared/infrastructure`. |
| `composition.server.ts` | Server composition root: the same use cases, wired to upstream adapters. Starts with `import 'server-only'`. |
| `index.ts` | Client-safe public API |
| `server.ts` | Server-only public API, starts with `import 'server-only'` |

**Where do business rules go?** Into `domain/rules/` as pure functions (`canChangeRole(actor, target)`). Use cases call them to enforce the rule. Presentation calls them for UX, for example to disable a button. The BFF runs the same use case with upstream adapters, so the rule is enforced server-side with the same code.

**Where do TanStack Query options go?** Into `presentation/queries/<entity>.queries.ts` as a factory that takes the use cases: `makeUserQueries(useCases)`. The browser composition root builds it with BFF adapters; the server composition root builds it with upstream adapters for Server Component prefetching. Both share the same `userKeys`, so hydration matches.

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

- `tsconfig.json`: `"paths": { "@/*": ["./src/*"] }`. Next.js reads it automatically.
- `vitest.config.ts`: `resolve.alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) }`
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
│   ├── dtos/user.dto.ts                    # browser ↔ BFF contract (Zod), owned by this app
│   ├── mappers/user.mapper.ts              # DTO ↔ domain
│   ├── repositories/user.http-repository.ts      # browser adapter → BFF (+ .test.ts)
│   ├── repositories/user.upstream-repository.ts  # server adapter → upstream, server-only
│   └── realtime/user.realtime-source.ts    # WebSocket adapter
├── presentation/
│   ├── components/users-table/             # users-table.tsx, .columns.tsx, .test.tsx
│   ├── components/user-role-cell/user-role-cell.tsx
│   ├── hooks/use-change-user-role.ts       # (+ .test.tsx)
│   ├── hooks/use-users-realtime-sync.ts
│   ├── queries/user.queries.ts             # userKeys + makeUserQueries
│   └── search-params/user.search-params.ts # nuqs parsers (shared by Server Components and client)
├── testing/
│   ├── factories/user.factory.ts
│   ├── fakes/in-memory-user.repository.ts
│   └── handlers/user.handlers.ts           # MSW, backed by the fake
├── composition.ts
├── composition.server.ts                   # import 'server-only'
├── index.ts
└── server.ts                               # import 'server-only'
```

## Shared and app-level folders

```
src/shared/
├── domain/            # errors.ts (AppError), brand.ts, pagination.ts
├── infrastructure/
│   ├── http/          # http-client.ts, api-client.ts (baseUrl '/api': the BFF)
│   ├── realtime/      # websocket-client.ts, sse-client.ts, realtime-client.ts
│   └── env/           # client-env.ts (NEXT_PUBLIC_* only)
├── ui/                # shadcn primitives + generic composites (data-table, virtual-table, stepper)
├── lib/               # cn, query-client, create-strict-context, error-messages
├── hooks/             # generic hooks
├── testing/           # render helpers, MSW server, fakes
└── types/             # *.d.ts module augmentation only
```

`shared/` never imports from `features/`. Code moves to `shared/` only when two or more features use it **and** it is free of domain knowledge.

## The app shell (`src/app/`, `src/server/`)

```
src/app/                              # ROUTING ONLY: thin files that compose feature public APIs
├── (marketing)/                      # public, SEO-indexed
├── (auth)/login/page.tsx             # public, noindex
├── (dashboard)/                      # authenticated, noindex
│   ├── layout.tsx                    # robots: { index: false }, session redirect
│   └── users/page.tsx                # server prefetch + HydrationBoundary + feature component
├── api/                              # BFF route handlers (one folder per resource)
│   └── users/route.ts, users/me/route.ts, users/[id]/role/route.ts
├── layout.tsx                        # metadataBase, fonts, <Providers>
├── providers.tsx                     # 'use client': QueryClientProvider, NuqsAdapter
├── sitemap.ts
└── robots.ts
src/server/                           # every file starts with import 'server-only'
├── env.ts, session.ts, upstream-client.ts, bff.ts
```

Rules:

1. **`app/` is routing only.** Pages, layouts and route handlers read params, call a feature's public API, and render or respond. See `app-router.md`.
2. **Server Components by default.** `'use client'` only on interactive leaves; providers live in `app/providers.tsx`.
3. **`src/server/` and every `*.server.ts` / `server.ts` file start with `import 'server-only'`**, so importing them into client code fails the build.
4. **Browser → BFF → upstream.** Client code calls only `/api/*`. See `bff.md`.
5. **Env:** `server/env.ts` (server-only) validates secrets with Zod at module load. `shared/infrastructure/env/client-env.ts` validates `NEXT_PUBLIC_*` values, reading each by name, because Next.js only inlines literally referenced `process.env.NEXT_PUBLIC_*`:

   ```ts
   // server/env.ts
   import 'server-only';
   export const serverEnv = z.object({ UPSTREAM_API_URL: z.url(), SESSION_SECRET: z.string() }).parse(process.env);

   // shared/infrastructure/env/client-env.ts
   export const clientEnv = z.object({ NEXT_PUBLIC_APP_URL: z.url() })
     .parse({ NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL });
   ```

6. **Public routes get SEO** (`seo.md`); `(dashboard)` and `(auth)` get `noindex`.
7. **Default exports** only where Next.js requires them: `page`, `layout`, `loading`, `error`, `not-found`, `sitemap`, `robots`, `opengraph-image`. Route handlers export named `GET`/`POST`/… .

## Public API rules

- `index.ts` lists explicit named exports. Never use `export *`; the public API should be a deliberate, reviewable list.
- Export what other modules need: feature components, hooks, domain types and rules, `userKeys` (so other features can invalidate), `userQueries` (for client components), and search-param parsers.
- Never export adapters, DTOs or mappers from `index.ts`. `server.ts` exports the server composition and the DTO schemas and mappers that BFF route handlers need.
- `app/` files and other features import only `@/features/<name>` or `@/features/<name>/server`. Tests may additionally import another feature's `testing/` helpers.

## Cross-feature dependencies

- The feature dependency graph must be acyclic. If `orders` needs `users` and `users` needs `orders`, extract the shared concept to `shared/domain` or into a new feature.
- `domain/` and `application/` never import other features. Shared concepts such as `Money` or `Page<T>` belong in `shared/domain`.
- One feature invalidates another's cache through the exported key factory: `queryClient.invalidateQueries({ queryKey: userKeys.all })`.
- Pages that compose several features do it in `app/` (a page or layout), never by making one feature reach into another's internals.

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
| BFF route handlers | `app/api/<resource>/route.ts` | `app/api/users/[id]/role/route.ts` |

## Checklist: adding a feature

1. `domain/entities/<entity>.entity.ts`: types, branded ID, constants (`as const`), guards. `domain/rules/<entity>.rules.ts`: business rules.
2. `application/ports/<entity>.repository.ts`: the port and its parameter types. `application/use-cases/<entity>.use-cases.ts`: `make<Feature>UseCases`.
3. `infrastructure/dtos/`, `mappers/`, `repositories/<entity>.http-repository.ts` (→ BFF) and `repositories/<entity>.upstream-repository.ts` (→ upstream, server-only).
4. `composition.ts` and `composition.server.ts`.
5. `presentation/queries/`, `search-params/`, `hooks/`, `components/<component>/`.
6. `index.ts` and `server.ts`.
7. `testing/factories/`, `testing/fakes/`, `testing/handlers/`.
8. Tests: domain rules, use cases with the fake, mapper and adapter with MSW, components with MSW.
9. App shell: the page (server prefetch + `HydrationBoundary`), its `loading.tsx`/`error.tsx`, and the BFF route handlers with tests. Public page → metadata and sitemap entry.
10. Run `scripts/check-architecture.mjs src`.

## Enforcement

- `scripts/check-architecture.mjs src` (in this skill) checks:
  - role sub-folders
  - `@/`-only imports
  - layer direction
  - framework-free domain and application layers
  - cross-feature imports only through the public API
  - server-only leaks into client code (`'use client'` files importing `server.ts`, `src/server/`, `composition.server.ts`)
  - SPA-only code creeping in (`react-router`, `import.meta.env`, `VITE_*`)
  - `shared → features` imports

  Run it after every structural change.
- ESLint (`tooling.md`) flags relative imports and layer violations in the editor.

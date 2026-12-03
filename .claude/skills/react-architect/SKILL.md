---
name: react-architect
description: Engineering standards for two separate kinds of project - React apps built with Vite + React Router (client-rendered SPA), and Next.js App Router apps. Each has its own track (architecture, data fetching, state, testing, tooling, verified starter project). Enforces clean layered architecture in feature modules, role sub-folders, @/ imports, Zod schemas and type definitions, React hook best practices, REST/WebSocket/SSE, TanStack Query/Table/Virtual, Redux Toolkit/Zustand/Context, shadcn/ui + Tailwind, compound components, testing (Vitest, Testing Library, MSW, Playwright) and Husky; plus the BFF pattern and SEO (metadata, sitemap, robots) on the Next.js track. Use for any task that creates, changes, reviews, tests or sets up React or Next.js code.
---

# React Architect

These standards apply to every change in a TypeScript React or Next.js codebase. They exist so that code written by different agents and people reads as if one careful senior engineer wrote it.

**React (Vite SPA) and Next.js are two different projects with two separate tracks.** Each track has its own guides and its own complete starter project. Work in exactly one track per project. Never copy code, files, folders or patterns from the other track.

```
react-architect/
├── SKILL.md
├── common/                  # plain React + TypeScript, identical in both tracks
│   ├── typescript.md
│   ├── react-hooks.md
│   └── ui-components.md
├── react/                   # TRACK 1: React + Vite + React Router (client-rendered)
│   ├── references/          # architecture, data-fetching, state-management, testing, tooling, anti-patterns
│   └── template/            # complete, verified project
├── nextjs/                  # TRACK 2: Next.js App Router (server components, BFF, SEO)
│   ├── references/          # architecture, app-router, bff, seo, data-fetching, state-management, testing, tooling, anti-patterns
│   └── template/            # complete, verified project
└── scripts/check-architecture.mjs
```

## Step 0 - Pick the track (always, before writing code)

Read `package.json`, `tsconfig.json`, the framework config, and the top two levels of `src/`.

| `package.json` has | Track | Read from | Never use |
|---|---|---|---|
| `next` | **Next.js** | `nextjs/references/`, `nextjs/template/` | `react/…`, React Router, `import.meta.env`, `VITE_*`, route `loader`s |
| `vite` (and no `next`) | **React** | `react/references/`, `react/template/` | `nextjs/…`, `'use client'`, `server-only`, `server.ts`, `composition.server.ts`, `src/server/`, BFF, `next/*`, Server Actions, SEO metadata files |

Then decide, within the track:

| Question | How to tell | What changes |
|---|---|---|
| Client state library | `@reduxjs/toolkit`, `zustand`, or neither | Use the one already installed. Never add a second global store. Neither → Context + `useReducer` first; Zustand only when a real global store is needed. |
| React Compiler | `babel-plugin-react-compiler`, or `reactCompiler: true` in `next.config` | On → no hand-written `useMemo`/`useCallback`/`memo`. Off → memoize only where `common/react-hooks.md` says. |
| Library majors | installed versions | Both starter projects are verified (type-check, lint, tests, build) on React 19.3, TanStack Query 5.108, TanStack Table 8.21, TanStack Virtual 3.14, Zod 4.6, nuqs 2.10, Vitest 5, MSW 2.15, Tailwind 4.3; React track also Vite 8 + React Router 7.18; Next.js track also Next.js 16.5. For other majors (TanStack Table 9, React Router 8, MSW 3), check that library's migration guide before copying a pattern. |
| Next.js only: version | installed `next` | ≥16: `proxy.ts` replaces `middleware.ts`; Cache Components (`'use cache'`). ≥15: `params`, `searchParams`, `cookies()`, `headers()` are async. |
| Next.js only: route audience | route group, path, auth | **Public** → SEO is mandatory (`nextjs/references/seo.md`). **Dashboard** → `noindex`, no SEO work. |
| Existing conventions | folder layout, naming, lint config | If the repo already has an established structure that differs from this skill, follow the repo. Point out the gap in your summary instead of half-migrating. |

## Non-negotiables (both tracks)

1. **Clean architecture inside every feature.** Four layers, `domain` → `application` → `infrastructure` → `presentation`, with dependencies pointing inward only. Components never call `fetch`. Domain files never import React. See the track's `architecture.md`.
2. **Features are modules.** Code lives in `src/features/<feature>/`. Everything outside a feature imports it only through its public API (`index.ts`; on the Next.js track also `server.ts`). No deep imports across features.
3. **Every layer is split into role folders**, never a flat pile: `domain/{entities,rules,events}`, `application/{ports,use-cases}`, `infrastructure/{dtos,mappers,repositories,realtime}`, `presentation/{components/<component>,hooks,queries,search-params,stores,forms}`, `testing/{factories,fakes,handlers}`.
4. **Every import is rooted at `@/`**: `@/features/users/domain/entities/user.entity`. No relative paths (`./`, `../../`), not even within one folder or in tests.
5. **One project, one track.** Nothing from the other track's files, folders, directives, packages or env conventions. The architecture check reports it as `platform-mismatch`.
6. **Validate every boundary with Zod.** API responses, request bodies, route and search params, env vars, form input, WebSocket and SSE messages. Infer types from schemas; never write a type twice. See `common/typescript.md`.
7. **Wire format is not the domain model.** DTO schemas live in `infrastructure/`. Mappers convert them to domain types. UI code never sees a raw API shape.
8. **Server state lives only in TanStack Query.** Never copy query data into `useState`, Redux, Zustand or Context. Realtime events write into the Query cache.
9. **The URL holds shareable UI state**: filters, sort, pagination and tabs, via `nuqs`.
10. **Effects only synchronize with external systems.** They never derive state, fetch data, or respond to user events. See `common/react-hooks.md`.
11. **Every IO error becomes an `AppError`** with a typed `code` at the infrastructure boundary.
12. **Tokens never live in JavaScript-readable storage.** Sessions are httpOnly cookies (React: set by the API; Next.js: the BFF's encrypted cookie).
13. **Strict TypeScript.** No `any`, no non-null `!`, and no `as` casts except branded-ID constructors and documented library gaps.
14. **shadcn/ui + Tailwind tokens.** Extend shadcn components in place. Variants use `cva`, classes merge with `cn()`, and colors are never hard-coded. See `common/ui-components.md`.
15. **Every change ships with tests at the right layer**, and every bug fix with a regression test.
16. **Never bypass git hooks** with `--no-verify`, and never disable a lint rule to get green. Fix the cause.

Track-specific non-negotiables:

- **React:** the browser calls the API directly through `apiClient` (`VITE_API_URL`, `credentials: 'include'`). Route modules are lazy and thin; loaders prefetch into TanStack Query with the injected QueryClient. No SEO-critical public pages on this track.
- **Next.js:** browser → BFF (`/api/*`) → upstream. Upstream URLs, secrets and tokens exist only in `server-only` modules. Server Components by default; `'use client'` only on interactive leaves. SEO on public routes only.

## Read the guide you need

Read only the files relevant to the task; each one is long. `<track>` is `react` or `nextjs`.

| Task | Read |
|---|---|
| New feature or module, moving code, "where does this go?", app shell | `<track>/references/architecture.md`, then copy from `<track>/template/` |
| REST calls, WebSocket, SSE, TanStack Query, caching, errors | `<track>/references/data-fetching.md` |
| Where state should live; Redux Toolkit; Zustand; Context; URL state; forms | `<track>/references/state-management.md` |
| Tests, test setup, MSW, Playwright | `<track>/references/testing.md` |
| Husky, lint-staged, commitlint, ESLint, CI, new project setup | `<track>/references/tooling.md` |
| Code review or refactoring | `<track>/references/anti-patterns.md`, plus the guide for that area |
| Types, schemas, DTOs, generics, module augmentation | `common/typescript.md` |
| Writing or reviewing components and hooks | `common/react-hooks.md` |
| shadcn, Tailwind, compound components, tables, virtualization, forms UI | `common/ui-components.md` |
| Next.js: pages, layouts, server/client split, Server Actions, caching | `nextjs/references/app-router.md` |
| Next.js: API routes, auth and session, calling upstream services | `nextjs/references/bff.md` |
| Next.js: metadata, sitemap, robots, structured data | `nextjs/references/seo.md` |

## Starter projects

Each track's `template/` is a complete, standalone project with `package.json`, configs, ESLint, Vitest, shadcn primitives, the shared infrastructure and one full vertical slice (the `users` feature). Both were installed from scratch and verified with type checks, lint, tests, a production build and the architecture check. Copy and rename from the template of **your** track instead of inventing a new shape.

- **`react/template/`**: `index.html`, `vite.config.ts` (Vite + Vitest), `src/app/` (entry, providers, router with injected QueryClient, auth-guard loader, lazy route modules, layout, error boundary, router test), `src/features/users/`, `src/shared/` (HTTP client → API, WebSocket/SSE clients, env, UI, testing helpers).
- **`nextjs/template/`**: `next.config.ts`, `vitest.config.ts`, `src/app/` (root layout, providers, `(auth)`, `(dashboard)` with noindex + session redirect, a prefetching page, BFF route handlers with tests), `src/server/` (env, encrypted session, upstream client, `bff()` wrapper), `src/features/users/` (with `composition.server.ts`, `server.ts`, upstream repository), `src/shared/`.

## Workflow

1. **Recon.** Do Step 0, then read the feature you are touching and its tests. Find an existing example of the same kind of thing and match it.
2. **Plan by layer.** Before editing, list the files you will create or change, each with its full `layer/role-folder/file` path. If the change spans features, decide which feature owns it.
3. **Build inside-out**: domain → application (ports, use cases) → infrastructure (DTO, mapper, adapter) → composition → presentation → app shell (React: route module + router entry; Next.js: page + BFF route handlers).
4. **Test alongside**, at the cheapest layer that proves the behavior.
5. **Verify** with the gate below. Never report done while a check fails.
6. **Report** what changed in each layer, any rule you could not follow and why, and anything left for a human (env vars, backend contracts, migrations).

## Verification gate

Run what the project defines. Typical scripts:

```bash
npm run typecheck                 # React: tsc --noEmit · Next.js: next typegen && tsc --noEmit
npm run lint                      # boundaries, react-hooks, tanstack-query, jsx-a11y (+ next on the Next.js track)
npm run test -- --run             # vitest
node <this-skill-dir>/scripts/check-architecture.mjs src   # layers, imports, platform-mismatch
npm run build                     # when routes, config, or (Next.js) server/client boundaries changed
npm run test:e2e                  # when a critical user journey changed
```

If a script is missing, say so. Never silently skip a check.

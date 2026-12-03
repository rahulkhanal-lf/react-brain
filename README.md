# react-brain

A Claude Code kit that makes AI agents write React and Next.js code the way a careful senior engineer would: clean layered architecture, strict TypeScript, tested, and checked automatically.

It supports **two separate kinds of project**, each with its own guides and its own verified starter project. They are never mixed:

| Track | Stack |
|---|---|
| **React** | Vite + React Router 7, client-rendered; the browser calls your API directly |
| **Next.js** | Next.js 16 App Router; Server Components, a BFF (`/api/*`) in front of upstream services, SEO for public routes |

Both use TanStack Query / Table / Virtual, Zod, nuqs, shadcn/ui + Tailwind, Redux Toolkit or Zustand or Context, Vitest + Testing Library + MSW, Playwright, ESLint and Husky.

## What's inside

```
react-brain/
├── CLAUDE.md                         # loaded in every session: the core rules + pointers
└── .claude/
    ├── settings.json                 # hooks + command permissions
    ├── hooks/                        # automatic checks (Node, no dependencies)
    ├── agents/                       # architecture-reviewer, feature-scaffolder
    ├── commands/                     # /new-feature, /review
    └── skills/react-architect/       # the standards
        ├── SKILL.md                  # entry point: pick the track, non-negotiables, which guide to read
        ├── common/                   # plain React + TypeScript (both tracks): typescript, react-hooks, ui-components
        ├── react/
        │   ├── references/           # architecture, data-fetching, state-management, testing, tooling, anti-patterns
        │   └── template/             # complete Vite project with a full "users" feature
        ├── nextjs/
        │   ├── references/           # architecture, app-router, bff, seo, data-fetching, state-management, testing, tooling, anti-patterns
        │   └── template/             # complete Next.js project with a full "users" feature
        └── scripts/check-architecture.mjs
```

| Piece | When it acts | What it does |
|---|---|---|
| `CLAUDE.md` | every session | The 10 rules that must never be missed, even when the skill isn't loaded |
| `react-architect` skill | when Claude works on React/Next.js code | Detailed guides and the starter projects to copy from |
| Hooks | automatically | Enforce the rules (see below). Claude Code runs them, not the model |
| Agents | when delegated to | `feature-scaffolder` builds a feature; `architecture-reviewer` reviews read-only |
| Commands | when you type them | `/new-feature`, `/review` |

## The architecture in one picture

Every feature is a module with four layers whose dependencies point inward only, and every layer is split into role folders:

```
src/features/users/
├── domain/          entities/  rules/  events/                 # pure TypeScript, no React
├── application/     ports/  use-cases/                         # business flow, depends on ports only
├── infrastructure/  dtos/  mappers/  repositories/  realtime/  # HTTP, WebSocket, SSE, Zod wire schemas
├── presentation/    components/<component>/  hooks/  queries/  search-params/  stores/  forms/
├── testing/         factories/  fakes/  handlers/              # test data, in-memory fakes, MSW
├── composition.ts                                              # wires adapters into use cases
└── index.ts                                                    # the only door into the feature
```

Imports always start at `@/` (`@/features/users/domain/entities/user.entity`), never `./` or `../../`. On the Next.js track a feature also has `composition.server.ts`, `server.ts` and an upstream repository, all `server-only`.

## Automatic checks (hooks)

| Hook | Trigger | Behavior |
|---|---|---|
| `post-edit-check.mjs` | after Claude edits a `.ts`/`.tsx` file under a React project's `src/` | Runs the architecture check and ESLint on that file. Problems go back to Claude, which must fix them. Only the edited file's problems are reported. |
| `pre-bash-guard.mjs` | before every shell command | Blocks anything that skips git hooks: `--no-verify`, `git commit -n`, `HUSKY=0`, changing `core.hooksPath`. |
| `stop-verify.mjs` | when Claude tries to finish a turn that changed source | Runs `npm run typecheck`, then `npm run test -- --run`, for each project edited. On failure Claude keeps working. Gives up after one retry so it can't loop. |

`settings.json` also pre-approves the safe check commands (typecheck, lint, test, architecture check) and denies commit/push with `--no-verify`.

Review or disable hooks any time with `/hooks` in Claude Code.

## Usage

### In a new project

Start from the starter project of your track:

```bash
cp -r .claude/skills/react-architect/react/template my-app      # or nextjs/template
cd my-app && npm install
npm run typecheck && npm run lint && npm run test -- --run && npm run build
```

Then copy the kit into it (next section) and rename the `users` feature or use it as a reference.

### In an existing project

Copy `CLAUDE.md` and the whole `.claude/` folder into the project root:

```bash
cp -r /path/to/react-brain/.claude /path/to/react-brain/CLAUDE.md /path/to/your-app/
```

If the project already has a `CLAUDE.md` or `.claude/settings.json`, merge them instead of overwriting. Restart Claude Code in the project afterwards.

Requirements: Node 20+, and the project's `package.json` scripts `typecheck`, `lint` and `test` (the starter projects have them). The hooks skip whatever isn't installed.

### Commands and agents

```text
/new-feature invoices  list, detail and mark-as-paid; only admins can mark paid
/review                         # reviews uncommitted changes
/review src/features/orders     # reviews a path
```

Or ask in plain words: "use the feature-scaffolder agent to add an orders feature", "have the architecture-reviewer check my changes".

### Run the checks yourself

```bash
node .claude/skills/react-architect/scripts/check-architecture.mjs src
```

It detects the track from `package.json` and reports:

- `layer-subfolder`: files directly in a layer's root
- `relative-import`: `./` or `../` imports
- `layer-direction`, `domain-framework`, `application-framework`, `presentation-infrastructure`: imports pointing the wrong way
- `deep-feature-import`, `cross-feature-core`: imports bypassing a feature's public API
- `shared-imports-feature`: `shared/` importing a feature
- `server-leak` (Next.js): server-only code reachable from client code
- `platform-mismatch`: code from the other track, e.g. `'use client'` in a Vite project or `react-router` in a Next.js project

## Verified versions

Both starter projects were installed from scratch and pass type-checking, lint, unit tests (React 22, Next.js 25), a production build and the architecture check on:

React 19.3 · Next.js 16.5 · Vite 8 · React Router 7.18 · TanStack Query 5.108 · TanStack Table 8.21 · TanStack Virtual 3.14 · Zod 4.6 · nuqs 2.10 · Vitest 5 · MSW 2.15 · Tailwind 4.3

For other major versions (TanStack Table 9, React Router 8, MSW 3), check the library's migration guide before reusing a pattern.

## Changing the kit

- Keep the two tracks separate: React content goes in `react/`, Next.js content in `nextjs/`, and `common/` holds only framework-neutral React and TypeScript.
- After changing a starter project, re-verify it: copy it somewhere, `npm install`, then run typecheck, lint, tests, build and the architecture check.
- Keep `CLAUDE.md` short. Details belong in the skill's guides.

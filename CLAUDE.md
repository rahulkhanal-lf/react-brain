# Project rules (React / Next.js)

For any work on React or Next.js code, use the **react-architect** skill (`.claude/skills/react-architect/SKILL.md`). It has the full guides and a verified starter project for each platform.

## Never break these

1. **Pick one track.** `next` in `package.json` → Next.js track (`nextjs/`). Otherwise Vite + React Router → React track (`react/`). Never copy files, folders or patterns from the other track.
2. **Clean architecture in every feature:** `src/features/<feature>/{domain,application,infrastructure,presentation,testing}`, dependencies pointing inward only. Components never call `fetch`; `domain/` and `application/` never import React or a framework.
3. **Role sub-folders in every layer**, never files directly in a layer's root: `domain/{entities,rules,events}`, `application/{ports,use-cases}`, `infrastructure/{dtos,mappers,repositories,realtime}`, `presentation/{components/<component>,hooks,queries,search-params,stores,forms}`.
4. **Imports start at `@/`.** Never `./` or `../`, including in tests.
5. **Other code reaches a feature only through its public API** (`index.ts`; on Next.js also `server.ts`).
6. **Zod at every boundary**; types are inferred from schemas. DTOs stay in `infrastructure/`; mappers produce domain types.
7. **Server state lives only in TanStack Query.** Shareable UI state (filters, sort, page) lives in the URL via nuqs.
8. **Strict TypeScript:** no `any`, no `!`, no `as` on unvalidated data.
9. **Next.js:** the browser calls only the BFF (`/api/*`); secrets and upstream URLs only in `server-only` modules; SEO only on public routes.
10. **Tests ship with every change.** Never bypass git hooks or disable a lint rule to get green.

## Automatic checks (hooks in `.claude/settings.json`)

- After every edit of a file under `src/`: the architecture check and ESLint run on that file. Fix what they report before moving on.
- Before every shell command: commands that skip git hooks are blocked.
- When you finish a turn that changed source: `npm run typecheck` and the unit tests run. If they fail, keep working.

## Helpers

- `/new-feature <name>`: scaffold a feature inside-out, with tests.
- `/review [path or scope]`: architecture and anti-pattern review of current changes.
- Agents: `feature-scaffolder`, `architecture-reviewer`.

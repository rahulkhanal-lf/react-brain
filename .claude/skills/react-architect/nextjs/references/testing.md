# Testing (Next.js)

## What to test where

Test at the **cheapest layer that proves the behavior**. Clean architecture is what makes most tests cheap.

| Layer / thing | Test type | Tools | Mock what |
|---|---|---|---|
| `domain/` rules, reducers, selectors | Unit | Vitest | Nothing (pure functions) |
| `application/` use cases | Unit | Vitest + in-memory fake repository (`testing/fakes/in-memory-*.repository.ts`) | The port, via a fake (not `vi.fn` spaghetti) |
| `infrastructure/` adapters, mappers | Integration | Vitest + **MSW** | The network only |
| Query factories, mutation hooks | Integration | `renderHook` + `renderWithProviders` + MSW | The network only |
| Components | Integration | Testing Library + `user-event` + MSW | The network only |
| WebSocket and SSE adapters | Integration | Vitest + MSW `ws` link, or a fake `WebSocketImpl` passed to the client | The socket |
| Next.js route handlers (BFF) | Integration | Call `GET(new NextRequest(...), ctx)` + MSW for upstream | Session module + upstream |
| Server Actions | Integration | Call the action directly | Session + upstream |
| Async Server Components, routing, auth redirects, hydration | E2E | **Playwright** | Nothing, or MSW/a stub upstream for determinism |
| SEO: metadata, sitemap, robots | Unit | Call `generateMetadata`, `sitemap()`, `robots()` | Server use cases |
| Accessibility | Integration + E2E | `vitest-axe` / `@axe-core/playwright` | — |
| Critical journeys (login, checkout, key CRUD) | E2E | Playwright | — |

Testing Library cannot render **async** Server Components. Test their logic through the use cases they call, and test the page with Playwright.

## Setup (see `nextjs/template/`)

Copy the configs from the templates:

- `vitest.config.ts` sets the `@` alias, aliases `server-only` to an empty module (so server code is testable), and sets test values for the server env vars.
- `vitest.setup.ts`:
  - starts MSW with `onUnhandledRequest: 'error'`, so unknown requests fail loudly
  - resets handlers and the fake realtime client after each test
  - `vi.mock`s the realtime client with `fakeRealtimeClient`, so no test opens a real socket. Tests push server events with `fakeRealtimeClient.emit({ topic, type, payload })`.

Other setup rules:

- Put `// @vitest-environment node` at the top of server tests (route handlers, server modules).
- Test BFF route handlers like `src/app/api/users/route.test.ts`: mock `@/server/session`, serve the upstream with MSW, call `GET(new NextRequest(url), context)`.
- `shared/testing/render.tsx`'s `renderWithProviders(ui, { searchParams })` gives every test a **fresh `QueryClient`** with `retry: false`, plus the nuqs testing adapter. It returns `user` (`userEvent.setup()`) and `queryClient`.

## Test data: factories and handlers per feature

```
features/users/testing/
├── factories/user.factory.ts                # buildUser(), buildUserDto() with overrides
├── fakes/in-memory-user.repository.ts       # a fake implementing UserRepository
└── handlers/user.handlers.ts                # MSW handlers for the browser ↔ BFF contract, backed by the fake
```

Because the MSW handlers are backed by the same fake repository the use-case tests use, a PATCH in a component test is visible to the next GET, just as with a real backend.

- Factories produce valid defaults. Tests override only what matters: `buildUser({ role: 'admin' })`.
- Handlers serve the **DTO shape** (wire format), so mapping is exercised too.
- Override a handler per test for edge cases: `server.use(http.get('*/api/users', () => HttpResponse.json({}, { status: 500 })))`.

## Writing tests

- **Query by role and accessible name**: `getByRole('button', { name: /save/i })`. Only fall back to `getByLabelText`/`getByText`, and use `data-testid` as a last resort. Role-based queries double as accessibility checks.
- **Interact like a user**: `await user.click(...)`, `await user.type(...)`. Don't use `fireEvent` unless no user-event equivalent exists.
- **Await async UI** with `findBy*` or `await waitFor(...)`. Never use arbitrary timeouts.
- **Assert outcomes, not implementation**: what the user sees, which request was sent (capture the body in the MSW handler), what the cache contains. Not which hook was called or how many times something rendered.
- One behavior per test, named as a sentence: `it('rolls back the role when the server rejects the change')`.
- Arrange-Act-Assert structure. No shared mutable state between tests; build data inside each test.
- Use `vi.useFakeTimers()` for debounce and backoff, with `shouldAdvanceTime: true` when combined with user-event. Fix the clock with `vi.setSystemTime` for date logic.
- No snapshot tests of component trees. Small inline snapshots of serialized data (a mapper's output, for example) are fine.
- **Every bug fix starts with a failing test** that reproduces it.

## Example: use case with a fake repository

```ts
it('refuses to let a member change roles', async () => {
  const actor = buildUser({ role: 'member' });
  const target = buildUser();
  const repo = createInMemoryUserRepository([actor, target]);
  const users = makeUserUseCases(repo);

  await expect(users.changeUserRole({ actor, target, role: 'admin' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  expect((await repo.getById(target.id)).role).toBe(target.role);
});
```

## Example: optimistic mutation rollback

```ts
it('rolls back the optimistic update when the server rejects the change', async () => {
  const { queryClient } = renderWithProviders(<></>);
  const target = buildUser({ role: 'viewer' });
  queryClient.setQueryData(userKeys.list(params), { items: [target], total: 1, page: 1, pageSize: 20 });
  server.use(http.patch('*/api/users/:id/role', () => HttpResponse.json({ error: { code: 'CONFLICT', message: 'x' } }, { status: 409 })));

  const { result } = renderHook(() => useChangeUserRole(), { wrapper: createWrapper(queryClient) });
  result.current.mutate({ actor: buildUser({ role: 'admin' }), target, role: 'member' });

  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(queryClient.getQueryData(userKeys.list(params))?.items[0]?.role).toBe('viewer');
});
```

## Playwright

- Keep journeys in `e2e/` and name them by user goal (`invite-teammate.spec.ts`).
- Use `getByRole` locators and web-first assertions (`await expect(locator).toBeVisible()`).
- Authenticate once in a `setup` project and reuse `storageState`.
- Make tests deterministic: seed data through an API or a stub upstream. Never depend on production data or test order.
- Run `@axe-core/playwright` on key pages.
- For public pages, assert SEO tags: `await expect(page).toHaveTitle(...)`, the canonical `link`, and the JSON-LD content.
- In CI: `retries: 2`, `trace: 'on-first-retry'`, parallel workers, against a production build (`next build && next start`).

## Definition of done for tests

- [ ] New domain rules and use cases have unit tests covering success, each rule violation, and edge cases.
- [ ] New adapters have MSW tests for success, an error status mapping to an `AppError` code, and a contract violation.
- [ ] New components have at least the happy path and one error or empty state, queried by role.
- [ ] Mutations have tests for success and, if optimistic, rollback.
- [ ] New BFF routes have tests for mapping, auth rejection, validation rejection and upstream error.
- [ ] A new critical journey has a Playwright test.
- [ ] `npm run test -- --run` passes and coverage thresholds hold.

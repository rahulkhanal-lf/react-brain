# Data Access: REST, WebSocket, SSE and TanStack Query (React SPA)

In this project the browser talks to the backend API directly. Every request goes through one HTTP client configured with `VITE_API_URL` and `credentials: 'include'`.

## The flow (every transport)

```
Component ──▶ useQuery(userQueries.list(p)) / useMutation ──▶ use case ──▶ port (UserRepository)
                       presentation                          application       ▲ implements
                                                                               │
                                     adapter (createUserHttpRepository) ───────┘   infrastructure
                                        │  DTO schema + mapper
                                        ▼
                         transport client (apiClient / realtimeClient / openSseStream)   shared/infrastructure
                                        │
                                        ▼
                                   backend API
```

- **Transport clients** in `shared/infrastructure/` know HTTP, WebSocket and SSE mechanics. They know nothing about users or orders.
- **Adapters** in `features/x/infrastructure/` know endpoints, DTOs and mapping. They implement application ports.
- **Use cases** know business flow and rules, and nothing about transport.
- **Presentation** knows TanStack Query and React, and nothing about endpoints.
- **Route loaders** (in `app/routes/`) only prefetch through the feature's public `userQueries`.

### Choosing a transport

| Need | Use |
|---|---|
| Request/response, CRUD, the default | REST via `apiClient` + TanStack Query |
| Server pushes to the client, one-way (notifications, progress, AI token streams, live feeds) | **SSE**: plain HTTP, auto-resume with `Last-Event-ID` |
| Bidirectional, low latency, high frequency (chat, collaboration, presence, trading) | **WebSocket** |
| "Fresh enough" data, no realtime infrastructure | TanStack Query `refetchInterval` polling |

## REST: the HTTP client

`shared/infrastructure/http/http-client.ts` is the only place that calls `fetch`. It:

- requires a **Zod `schema`** for every response, and throws `AppError('CONTRACT')` when validation fails
- normalizes every failure to `AppError` with a `code`: `NETWORK`, `TIMEOUT`, `ABORTED`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `VALIDATION`, `RATE_LIMITED`, `SERVER`, `CONTRACT`, `UNKNOWN`
- reads an `{ error: { code, message, details } }` error body when the API sends one, so backend error codes survive
- supports `AbortSignal` (TanStack Query passes one; always forward it) plus a per-request timeout
- injects headers through `getHeaders` (CSRF token, locale, tenant)

`shared/infrastructure/http/api-client.ts` is the one configured instance:

```ts
export const apiClient = createHttpClient({ baseUrl: clientEnv.VITE_API_URL, credentials: 'include' });
```

```ts
// features/users/infrastructure/repositories/user.http-repository.ts
export const createUserHttpRepository = (http: HttpClient): UserRepository => ({
  async list(params, signal) {
    const dto = await http.get('/users', {
      schema: userPageDtoSchema,
      query: toListUsersQueryDto(params),
      signal,
    });
    return toUserPage(dto);
  },
  // ...
});
```

Rules:

- Repository methods return **domain types**, never DTOs and never `Response`.
- Every read method accepts `signal?: AbortSignal` and passes it down.
- Build URLs with `encodeURIComponent` for path segments, and pass the `query` object for query strings; never concatenate strings.
- Retry policy lives in the Query client: never retry 4xx, retry `NETWORK`, `TIMEOUT`, `SERVER` and `RATE_LIMITED` at most twice with backoff. Mutations are not retried unless they are idempotent.
- Uploads that need progress events use `XMLHttpRequest`, wrapped in an adapter that has the same error normalization.
- **Auth:** the session is an httpOnly cookie set by the API. Never read or store tokens in JavaScript-accessible storage. Cookie-authenticated mutations need CSRF protection from the API (SameSite cookies plus a CSRF token header via `getHeaders`, or a custom header the API requires).

## TanStack Query

### Client defaults

`shared/lib/query-client.ts` exports `makeQueryClient()`:

- `staleTime: 60_000`, so data isn't refetched on every mount. Tune per query.
- `retry: (count, error) => isRetryable(error) && count < 2`
- mutations don't retry
- `app/main.tsx` creates exactly one client and passes it to both the providers and `createAppRouter(queryClient)`. Tests create a fresh one per test.

### Key factories and `queryOptions`

```ts
export const userKeys = {
  all: ['users'] as const,
  lists: () => [...userKeys.all, 'list'] as const,
  list: (params: ListUsersParams) => [...userKeys.lists(), params] as const,
  details: () => [...userKeys.all, 'detail'] as const,
  detail: (id: UserId) => [...userKeys.details(), id] as const,
  current: () => [...userKeys.all, 'current'] as const,
};

export const makeUserQueries = (useCases: UserUseCases) => ({
  list: (params: ListUsersParams) =>
    queryOptions({
      queryKey: userKeys.list(params),
      queryFn: ({ signal }) => useCases.listUsers(params, signal),
      placeholderData: keepPreviousData,
    }),
});
```

- Keys are hierarchical, so `invalidateQueries({ queryKey: userKeys.lists() })` hits every list.
- **Everything the `queryFn` uses goes into the key.** `@tanstack/eslint-plugin-query`'s `exhaustive-deps` rule checks this.
- Call `useQuery(userQueries.list(params))` at the call site. The same options object works with `useSuspenseQuery`, `queryClient.query` (route-loader prefetch), `getQueryData` (typed through `DataTag`) and `invalidateQueries`.
- Recent TanStack Query 5.x versions deprecate `prefetchQuery`, `fetchQuery` and `ensureQueryData` in favor of `queryClient.query(options)`. A prefetch is `queryClient.query(options).catch(noop)`. On versions without `query()`, use `prefetchQuery`.
- Use `select` to derive or narrow data per component. Don't transform inside `queryFn` for one consumer's benefit.

### Prefetching in route loaders

```tsx
// app/routes/users.route.tsx
export const createUsersLoader =
  (queryClient: QueryClient) =>
  async ({ request }: LoaderFunctionArgs) => {
    const params = toListUsersParams(loadUsersSearchParams(request.url));
    await queryClient.query(userQueries.list(params)).catch(noop); // errors render in the table, not the route
    return null;
  };
```

- The loader and the component build `ListUsersParams` with the same parsers, so the component's `useQuery` finds the prefetched data and doesn't request it again.
- Swallow prefetch errors (`.catch(noop)`) so the component shows its own error state. Let errors through only when the page cannot render at all, so the route's `ErrorBoundary` handles them.
- For data that's nice-to-have, don't `await`: start the prefetch and return, so navigation isn't blocked.

### Mutations

```ts
export function useChangeUserRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ChangeUserRoleInput) => userUseCases.changeUserRole(input),
    onMutate: async ({ target, role }) => {
      await queryClient.cancelQueries({ queryKey: userKeys.lists() });
      const snapshots = queryClient.getQueriesData<Page<User>>({ queryKey: userKeys.lists() });
      queryClient.setQueriesData<Page<User>>({ queryKey: userKeys.lists() }, (page) =>
        page && { ...page, items: page.items.map((u) => (u.id === target.id ? { ...u, role } : u)) });
      return { snapshots };
    },
    onError: (_error, _input, context) => {
      context?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data));
    },
    onSettled: (_data, _error, { target }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: userKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: userKeys.detail(target.id) }),
      ]),
  });
}
```

- **Optimistic updates** follow cancel → snapshot → set → roll back on error → invalidate on settle. Use them when success is very likely and latency is noticeable.
- **Invalidate rather than hand-edit** the cache after success, unless the response contains the complete updated entity. In that case, `setQueryData` the detail and invalidate the lists.
- Return the invalidation promise from `onSettled`, so `isPending` stays true until fresh data arrives.
- Put user feedback such as toasts in the component's `mutate(vars, { onSuccess })` callbacks, not in the hook, so the hook stays reusable.

### Loading and error UI

- Use `useSuspenseQuery` with `<Suspense>` and an error boundary where data is required to render. Use `useQuery` with `isPending`/`isError` when the component has a meaningful partial state.
- Show stale data while revalidating. With `placeholderData: keepPreviousData` for pagination, show a subtle `isFetching` indicator instead of skeletons.
- Show messages based on `error.code`: `NOT_FOUND` → empty state, `FORBIDDEN` → permission message, `VALIDATION` → field errors from `error.details`.
- `UNAUTHORIZED` is handled globally: the `QueryCache`'s `onError` sends the user to `/login?returnTo=…`, and route guards do the same on navigation.

### Pagination and infinite lists

- Server-side tables: page, size, sort and filter come from the URL (nuqs), go into `ListParams`, and from there into the key, with `keepPreviousData`.
- Infinite feeds: `infiniteQueryOptions` with a cursor (`getNextPageParam: (last) => last.nextCursor ?? undefined`), combined with TanStack Virtual for rendering.

## WebSocket

`shared/infrastructure/realtime/websocket-client.ts` is a transport-only connection manager:

- **One connection per tab**, shared by every feature. Topics are ref-counted: the first subscriber sends `subscribe`, the last one sends `unsubscribe`, and the socket closes when no topics remain.
- **Reconnects** with exponential backoff plus jitter, re-subscribes every active topic after reconnecting, and reconnects immediately when the browser comes back `online`.
- **Heartbeat**: pings on an interval and force-closes a silent connection, so half-open sockets are detected.
- **Validates the envelope** `{ topic, type, payload }` with Zod; feature adapters validate payloads.
- **Outbox**: messages sent while disconnected are queued (bounded) and flushed on open.
- Exposes `getStatus()` and `onStatusChange()` for `useSyncExternalStore`.
- Gets its URL from an async function. `realtime-client.ts` fetches a short-lived, single-use ticket URL from the API (`POST /realtime/ticket`, authenticated by the session cookie) before every connect, so no long-lived token appears in a URL.

Feature adapter, implementing an application port:

```ts
// application/ports/user-events.source.ts
export interface UserEventsSource {
  subscribe(listener: (event: UserEvent) => void): () => void;
}

// infrastructure/realtime/user.realtime-source.ts
export const createUserRealtimeSource = (client: WebSocketClient): UserEventsSource => ({
  subscribe: (listener) =>
    client.subscribe('users', (message) => {
      const parsed = userEventDtoSchema.safeParse(message);
      if (!parsed.success) return reportContractViolation('users', parsed.error);
      listener(toUserEvent(parsed.data));
    }),
});
```

Presentation syncs events **into the Query cache**:

```ts
export function useUsersRealtimeSync() {
  const queryClient = useQueryClient();
  useEffect(
    () =>
      userEvents.subscribe((event) => {
        switch (event.type) {
          case 'user.updated':
            queryClient.setQueryData(userKeys.detail(event.user.id), event.user);
            queryClient.setQueriesData<Page<User>>({ queryKey: userKeys.lists() }, (page) => /* replace */);
            return;
          case 'user.created':
            void queryClient.invalidateQueries({ queryKey: userKeys.lists() });
            return;
          case 'user.deleted':
            queryClient.removeQueries({ queryKey: userKeys.detail(event.userId) });
            void queryClient.invalidateQueries({ queryKey: userKeys.lists() });
            return;
          default:
            return event satisfies never;
        }
      }),
    [queryClient],
  );
}
```

Rules:

- Never keep a parallel `useState` copy of realtime data. Events either patch the cache (when the payload is a complete entity) or invalidate it (when it isn't).
- After a reconnect, invalidate the feature's queries, because events were missed while offline.
- Show connection status (`useConnectionStatus()` in `shared/hooks`) in apps where staleness matters.

## Server-Sent Events

`shared/infrastructure/realtime/sse-client.ts` exports `openSseStream(url, options)`, which is built on `fetch` rather than `EventSource` because:

- `EventSource` can't send custom headers or `POST` bodies (needed for AI prompts and CSRF headers)
- you control retry, backoff and error normalization

It parses the SSE wire format (`event:`, `data:`, `id:`, `retry:`), resumes with `Last-Event-ID`, reconnects with backoff unless the stream is aborted or the server returns 4xx, and returns a `close()` function. Pass `credentials: 'include'` so the session cookie is sent cross-origin.

Usage in an adapter (an AI response stream):

```ts
export const createAssistantSseStream = (): AssistantStream => ({
  stream: (prompt, onToken, signal) =>
    new Promise<void>((resolve, reject) => {
      openSseStream(`${clientEnv.VITE_API_URL}/assistant/stream`, {
        method: 'POST',
        body: { prompt },
        signal,
        reconnect: false,                         // a completion can't be resumed
        onMessage: (msg) => {
          if (msg.event === 'done') return resolve();
          const parsed = tokenSchema.safeParse(JSON.parse(msg.data));
          if (parsed.success) onToken(parsed.data.text);
        },
        onError: reject,
      });
    }),
});
```

- For notification streams, pair the stream with Query the same way as WebSocket events: patch or invalidate the cache.
- For token streams, the streamed text is local UI state (`useReducer`) until the completion is persisted. Then invalidate the conversation query.

## Errors end to end

```
API 5xx ─▶ apiClient: AppError('SERVER')  (API error code preserved when the body has one)
        ─▶ useQuery error typed AppError
        ─▶ UI picks a message by code (shared/lib/error-messages.ts)
```

- Never show a raw API `message` to users unless its code is `VALIDATION`. Map codes to friendly copy in one place (`shared/lib/error-messages.ts`).
- Report `CONTRACT` errors to monitoring: they mean the API changed underneath you.

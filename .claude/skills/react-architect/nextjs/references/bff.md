# BFF (Backend for Frontend) in Next.js

The Next.js server is the frontend's own backend. The browser talks only to it, and it talks to upstream services.

```
Browser ──(same-origin, httpOnly session cookie)──▶ Next.js /api/* route handlers
                                                        │ bff(): auth, CSRF check, Zod in/out, error mapping
                                                        ▼
                                              server use cases (same application layer)
                                                        │
                                              upstream adapters (createUserUpstreamRepository)
                                                        │ upstream httpClient: base URL, Bearer token, timeout, request id
                                                        ▼
                                              Upstream APIs / microservices
```

## Why

- **Security:** access tokens never reach JavaScript (httpOnly cookies), so XSS can't steal them. Upstream URLs, API keys and service credentials stay on the server.
- **Shape:** aggregate several upstream calls into one response per screen, strip fields the UI doesn't need, and rename snake_case to the app's vocabulary.
- **Stability:** the browser contract (`user.dto.ts`) is owned by the frontend team; upstream changes are absorbed by one adapter.
- **Operations:** one place for rate limiting, caching, request IDs and logging. Same origin means no CORS.

## Building blocks (see `nextjs/template/src/server/`)

| File | Responsibility |
|---|---|
| `server/env.ts` | Zod-validated server env (`UPSTREAM_API_URL`, `SESSION_SECRET`) |
| `server/session.ts` | Encrypted, httpOnly session cookie: `getSession`, `createSession`, `deleteSession` |
| `server/upstream-client.ts` | `createUpstreamClient()`: the shared `httpClient` pointed at upstream, with the session's Bearer token and an `X-Request-Id` |
| `server/bff.ts` | `bff(schemas, handler)`: wraps route handlers with session check, same-origin check on mutations, Zod parsing of params, query and body, and `AppError` → HTTP mapping |
| `features/x/composition.server.ts` | `getServerXUseCases()`: use cases wired to upstream adapters, `cache()`-deduped per request |
| `features/x/server.ts` | Server public API: composition, DTO schemas and mappers for route handlers |

## A route handler

```ts
// app/api/users/route.ts
import { bff } from '@/server/bff';
import { getServerUserUseCases, listUsersQueryDtoSchema, fromListUsersQueryDto, toUserPageDto } from '@/features/users/server';

export const GET = bff({ query: listUsersQueryDtoSchema }, async ({ query, request }) => {
  const users = await getServerUserUseCases();
  const page = await users.listUsers(fromListUsersQueryDto(query), request.signal);
  return toUserPageDto(page);
});
```

```ts
// app/api/users/[id]/role/route.ts
export const PATCH = bff(
  { params: z.object({ id: z.string().min(1) }), body: updateUserRoleDtoSchema },
  async ({ params, body, session }) => {
    const users = await getServerUserUseCases();
    const [actor, target] = await Promise.all([
      users.getUser(toUserId(session.userId)),
      users.getUser(toUserId(params.id)),
    ]);
    return toUserDto(await users.changeUserRole({ actor, target, role: body.role })); // domain rule enforced here too
  },
);
```

A route handler does four things: parse (done by `bff()`), call use cases, map to the browser DTO, return. Nothing else.

## Rules

1. **Explicit endpoints, not a blind proxy.** An `app/api/[...path]` passthrough re-exposes the whole upstream surface and gives up shaping, validation and authorization. It's acceptable only as a temporary migration step, with an allowlist.
2. **Validate both directions.** Input with the `bff()` schemas. Upstream responses with the upstream adapter's schemas (the upstream `httpClient` requires one).
3. **The browser contract is the feature's DTO.** Route handlers return `toUserDto(domain)`. Never return upstream payloads.
4. **Authenticate every handler.** `bff()` requires a session by default. Authorize per resource, either inside the use case (domain rules) or upstream, and never trust IDs from the client without checking ownership.
5. **CSRF:** session cookies are `SameSite=Lax`, and `bff()` rejects mutations whose `Origin` doesn't match. Behind a proxy, make sure the host and protocol headers are forwarded correctly, or compare against the configured app URL.
6. **Don't leak internals.** Upstream 5xx and contract errors become a generic `502` with the code only. Forward `VALIDATION` details, which the user needs to fix input.
7. **Propagate cancellation and timeouts.** Pass `request.signal` to use cases. The upstream client has a timeout. Retry only idempotent GETs.
8. **Correlation:** generate or forward `X-Request-Id` upstream, and include it in logs and error responses.
9. **Caching:** authenticated responses get `Cache-Control: private, no-store`. Public BFF data can use `s-maxage` + `stale-while-revalidate`, or `'use cache'` in the use-case call path.
10. **Aggregation:** when a screen needs data from several upstream services, create a **screen use case** in the owning feature's application layer that calls several ports in parallel. Don't put that orchestration in route handlers.

## Auth flow

```
POST /api/auth/login  { email, password }
  → bff route (no session required) → upstream /oauth/token
  → createSession({ userId, accessToken, refreshToken, expiresAt })   // encrypted JWE, httpOnly, Secure, SameSite=Lax, Path=/
  → 204
Any /api/* request
  → getSession() decrypts the cookie → upstream client adds Authorization: Bearer <accessToken>
  → when the access token is near expiry: refresh single-flight (one refresh per session in flight), rewrite the cookie
POST /api/auth/logout → deleteSession() → optionally revoke upstream
```

- Never return tokens to the browser. Return a `me` DTO instead.
- If the session payload grows large (cookies max out around 4 KB) or must be revocable, store a session ID in the cookie and the tokens in a server store (Redis).
- An established auth library (Auth.js, Better Auth, or your IdP's SDK) can replace `session.ts`, as long as tokens stay server-side and the rest of this architecture stays the same.

## Streaming SSE through the BFF

```ts
// app/api/notifications/stream/route.ts
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) return new Response(null, { status: 401 });
  const lastEventId = request.headers.get('last-event-id');
  const upstream = await fetch(`${serverEnv.UPSTREAM_API_URL}/v1/notifications/stream`, {
    headers: {
      Authorization: `Bearer ${session.accessToken}`,
      Accept: 'text/event-stream',
      ...(lastEventId ? { 'Last-Event-ID': lastEventId } : {}),
    },
    signal: request.signal,                     // closes the upstream stream when the browser disconnects
  });
  if (!upstream.ok || !upstream.body) return new Response(null, { status: 502 });
  return new Response(upstream.body, {
    headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' },
  });
}
```

To transform events instead of passing them through, pipe `upstream.body` through a `TransformStream` that parses, validates, maps and re-serializes them.

## WebSocket tickets

Route handlers can't upgrade connections to WebSockets. The pattern is:

```ts
// app/api/realtime/ticket/route.ts
export const POST = bff({}, async ({ session }) => {
  const ticket = await issueRealtimeTicket(session); // upstream call: short-lived (30-60 s), single-use, scoped to the user
  return { url: `${serverEnv.REALTIME_URL}?ticket=${encodeURIComponent(ticket)}` };
});
```

The browser's `webSocketClient` calls this before every (re)connect.

## Testing the BFF

- Route handlers are plain functions: `await GET(new NextRequest('http://localhost/api/users?page=2'), { params: Promise.resolve({}) })`.
- Mock `@/server/session` with `vi.mock`, and mock the upstream API with MSW (`http.get('https://upstream.test/v1/users', ...)`).
- Assert on the mapping (the upstream shape becomes the browser DTO), status codes for each `AppError` code, the auth rejection, and the cross-origin rejection. The template has an example: `nextjs/template/src/app/api/users/route.test.ts`.

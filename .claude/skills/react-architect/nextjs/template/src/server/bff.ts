import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import type { z } from 'zod';
import { AppError, isAppError, type AppErrorCode } from '@/shared/domain/errors';
import { getSession, type Session } from '@/server/session';

type Schemas = { params?: z.ZodType; query?: z.ZodType; body?: z.ZodType };
type Infer<S> = S extends z.ZodType ? z.output<S> : undefined;

export type BffContext<S extends Schemas> = {
  request: NextRequest;
  session: Session;
  params: Infer<S['params']>;
  query: Infer<S['query']>;
  body: Infer<S['body']>;
};

type RouteContext = { params: Promise<Record<string, string | string[] | undefined>> };

const STATUS: Record<AppErrorCode, number> = {
  NETWORK: 502,
  TIMEOUT: 504,
  ABORTED: 499,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  VALIDATION: 422,
  RATE_LIMITED: 429,
  SERVER: 502,
  CONTRACT: 502,
  UNKNOWN: 500,
};

// Upstream internals never reach the browser for these codes.
const HIDDEN_MESSAGE: Partial<Record<AppErrorCode, string>> = {
  NETWORK: 'Upstream service unavailable',
  TIMEOUT: 'Upstream service timed out',
  SERVER: 'Upstream service failed',
  CONTRACT: 'Upstream service returned an unexpected response',
  UNKNOWN: 'Unexpected error',
};

export function toErrorResponse(error: unknown): NextResponse {
  const appError = isAppError(error) ? error : new AppError('UNKNOWN', 'Unexpected error', { cause: error });
  const status = STATUS[appError.code];
  if (status >= 500) console.error('[bff]', appError.code, appError.message, appError.cause ?? appError.details);

  return NextResponse.json(
    {
      error: {
        code: appError.code,
        message: HIDDEN_MESSAGE[appError.code] ?? appError.message,
        ...(appError.code === 'VALIDATION' ? { details: appError.details } : {}),
      },
    },
    { status, headers: { 'Cache-Control': 'private, no-store' } },
  );
}

export function parseOrThrow<S extends z.ZodType>(schema: S, input: unknown, part: string): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) throw new AppError('VALIDATION', `Invalid ${part}`, { details: result.error.issues });
  return result.data;
}

function assertSameOrigin(request: NextRequest): void {
  const origin = request.headers.get('origin');
  // Behind a proxy, make sure Host/X-Forwarded-* are forwarded, or compare with the configured app URL instead.
  if (origin && origin !== request.nextUrl.origin) {
    throw new AppError('FORBIDDEN', 'Cross-origin request rejected');
  }
}

async function readJsonBody(request: NextRequest): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError('VALIDATION', 'Request body must be valid JSON');
  }
}

/**
 * Authenticated BFF route handler: session required, same-origin mutations, Zod-validated
 * params/query/body, AppError -> HTTP mapping. Return a DTO (JSON), a Response, or undefined (204).
 * Unauthenticated endpoints (login) use parseOrThrow + toErrorResponse directly.
 */
export function bff<S extends Schemas>(schemas: S, handler: (context: BffContext<S>) => Promise<unknown>) {
  return async (request: NextRequest, context: RouteContext): Promise<Response> => {
    try {
      const session = await getSession();
      if (!session) throw new AppError('UNAUTHORIZED', 'Not authenticated');
      if (request.method !== 'GET' && request.method !== 'HEAD') assertSameOrigin(request);

      const params: unknown = schemas.params ? parseOrThrow(schemas.params, await context.params, 'route params') : undefined;
      const query: unknown = schemas.query
        ? parseOrThrow(schemas.query, Object.fromEntries(request.nextUrl.searchParams), 'query')
        : undefined;
      const body: unknown = schemas.body ? parseOrThrow(schemas.body, await readJsonBody(request), 'body') : undefined;

      const result = await handler({ request, session, params, query, body } as BffContext<S>);

      if (result instanceof Response) return result;
      if (result === undefined) return new NextResponse(null, { status: 204 });
      return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch (error) {
      return toErrorResponse(error);
    }
  };
}

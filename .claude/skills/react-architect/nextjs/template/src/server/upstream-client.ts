import 'server-only';
import { createHttpClient, type HttpClient } from '@/shared/infrastructure/http/http-client';
import { serverEnv } from '@/server/env';
import { getSession } from '@/server/session';

/** The same HttpClient as the browser uses (same errors, same Zod parsing), pointed at upstream with the user's token. */
export async function createUpstreamClient(): Promise<HttpClient> {
  const session = await getSession();
  const requestId = crypto.randomUUID();

  return createHttpClient({
    baseUrl: serverEnv.UPSTREAM_API_URL,
    timeoutMs: 10_000,
    getHeaders: () => ({
      'X-Request-Id': requestId,
      ...(session ? { Authorization: `Bearer ${session.accessToken}` } : {}),
    }),
  });
}

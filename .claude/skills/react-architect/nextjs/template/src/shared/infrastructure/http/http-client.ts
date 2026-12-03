import type { z } from 'zod';
import { AppError, isAppErrorCode, type AppErrorCode } from '@/shared/domain/errors';

type QueryValue = string | number | boolean | null | undefined;

export type RequestOptions<S extends z.ZodType> = {
  schema: S;
  query?: Record<string, QueryValue>;
  body?: unknown;
  headers?: HeadersInit;
  signal?: AbortSignal | undefined;
  timeoutMs?: number;
};

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Request = <S extends z.ZodType>(path: string, options: RequestOptions<S>) => Promise<z.output<S>>;

export type HttpClient = {
  get: Request;
  post: Request;
  put: Request;
  patch: Request;
  delete: Request;
};

export type HttpClientConfig = {
  /** Absolute URL, or a same-origin path such as `/api` in the browser. */
  baseUrl: string;
  getHeaders?: () => HeadersInit | Promise<HeadersInit>;
  timeoutMs?: number;
  credentials?: RequestCredentials;
  fetch?: typeof fetch;
};

const STATUS_TO_CODE: Record<number, AppErrorCode> = {
  400: 'VALIDATION',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'VALIDATION',
  429: 'RATE_LIMITED',
};

const codeFromStatus = (status: number): AppErrorCode =>
  STATUS_TO_CODE[status] ?? (status >= 500 ? 'SERVER' : 'UNKNOWN');

function buildUrl(baseUrl: string, path: string, query: RequestOptions<z.ZodType>['query']): string {
  // Relative bases resolve against the page origin; on the server they throw, which is intended.
  const origin = typeof window === 'undefined' ? undefined : window.location.origin;
  const url = new URL(`${baseUrl.replace(/\/$/, '')}${path}`, origin);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.append(key, String(value));
  }
  return url.toString();
}

async function readJson(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

type ErrorBody = { error?: { code?: unknown; message?: unknown; details?: unknown }; message?: unknown };

function toHttpError(response: Response, body: unknown): AppError {
  const payload = (typeof body === 'object' && body !== null ? body : {}) as ErrorBody;
  const code = isAppErrorCode(payload.error?.code) ? payload.error.code : codeFromStatus(response.status);
  const message =
    typeof payload.error?.message === 'string'
      ? payload.error.message
      : typeof payload.message === 'string'
        ? payload.message
        : `Request failed with status ${String(response.status)}`;
  return new AppError(code, message, { status: response.status, details: payload.error?.details ?? body });
}

function toTransportError(error: unknown, signal: AbortSignal | undefined): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return new AppError('TIMEOUT', 'The request timed out', { cause: error });
  }
  if (signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
    return new AppError('ABORTED', 'The request was cancelled', { cause: error });
  }
  return new AppError('NETWORK', 'Network request failed', { cause: error });
}

export function createHttpClient(config: HttpClientConfig): HttpClient {
  const doFetch = config.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  const request =
    (method: Method): Request =>
    async (path, options) => {
      const timeout = AbortSignal.timeout(options.timeoutMs ?? config.timeoutMs ?? 15_000);
      const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
      const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

      const headers = new Headers(await config.getHeaders?.());
      new Headers(options.headers).forEach((value, key) => {
        headers.set(key, value);
      });
      headers.set('Accept', 'application/json');
      if (options.body !== undefined && !isFormData) headers.set('Content-Type', 'application/json');

      let response: Response;
      try {
        response = await doFetch(buildUrl(config.baseUrl, path, options.query), {
          method,
          headers,
          signal,
          credentials: config.credentials ?? 'same-origin',
          body:
            options.body === undefined
              ? undefined
              : isFormData
                ? (options.body as FormData)
                : JSON.stringify(options.body),
        });
      } catch (error) {
        throw toTransportError(error, options.signal);
      }

      let body: unknown;
      try {
        body = await readJson(response);
      } catch (error) {
        throw toTransportError(error, options.signal);
      }
      if (!response.ok) throw toHttpError(response, body);

      const parsed = options.schema.safeParse(body);
      if (!parsed.success) {
        throw new AppError('CONTRACT', `Unexpected response shape from ${method} ${path}`, {
          status: response.status,
          details: parsed.error.issues,
        });
      }
      return parsed.data;
    };

  return {
    get: request('GET'),
    post: request('POST'),
    put: request('PUT'),
    patch: request('PATCH'),
    delete: request('DELETE'),
  };
}

import { AppError } from '@/shared/domain/errors';

export type SseMessage = {
  id: string | undefined;
  event: string;
  data: string;
};

export type SseOptions = {
  onMessage: (message: SseMessage) => void;
  onOpen?: () => void;
  /** Terminal errors only: 4xx responses, or retries exhausted. */
  onError?: (error: AppError) => void;
  method?: 'GET' | 'POST';
  body?: unknown;
  headers?: HeadersInit;
  signal?: AbortSignal;
  /** Set false for streams that cannot be resumed (e.g. one-off AI completions). */
  reconnect?: boolean;
  retryMs?: number;
  maxRetries?: number;
  fetch?: typeof fetch;
};

/** Incremental parser for the text/event-stream format. Feed it chunks; it emits complete events. */
export function createSseParser(emit: (message: SseMessage) => void, onRetry: (ms: number) => void) {
  let buffer = '';
  let data: string[] = [];
  let event = '';
  let id: string | undefined;
  let lastEventId: string | undefined;

  const dispatch = () => {
    if (data.length > 0) emit({ id, event: event || 'message', data: data.join('\n') });
    data = [];
    event = '';
  };

  const processLine = (line: string) => {
    if (line === '') {
      dispatch();
      return;
    }
    if (line.startsWith(':')) return; // comment / keep-alive
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');
    switch (field) {
      case 'data':
        data.push(value);
        return;
      case 'event':
        event = value;
        return;
      case 'id':
        id = value;
        lastEventId = value;
        return;
      case 'retry': {
        const ms = Number(value);
        if (Number.isInteger(ms) && ms >= 0) onRetry(ms);
        return;
      }
      default:
        return;
    }
  };

  return {
    push(chunk: string) {
      buffer += chunk;
      const lines = buffer.split(/\r\n|\r|\n/);
      buffer = lines.pop() ?? '';
      lines.forEach(processLine);
    },
    getLastEventId: () => lastEventId,
  };
}

/** fetch-based SSE: supports headers, POST bodies, Last-Event-ID resume and backoff. Returns close(). */
export function openSseStream(url: string, options: SseOptions): () => void {
  const controller = new AbortController();
  const signal = options.signal ? AbortSignal.any([options.signal, controller.signal]) : controller.signal;
  const doFetch = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const maxRetries = options.maxRetries ?? Number.POSITIVE_INFINITY;
  let retryMs = options.retryMs ?? 3_000;
  let retries = 0;
  // A function, not a property read: TS would otherwise narrow `signal.aborted` to false across awaits.
  const isAborted = () => signal.aborted;

  const parser = createSseParser(options.onMessage, (ms) => {
    retryMs = ms;
  });

  const fail = (error: AppError) => {
    controller.abort();
    options.onError?.(error);
  };

  const run = async (): Promise<void> => {
    while (!isAborted()) {
      try {
        const headers = new Headers(options.headers);
        headers.set('Accept', 'text/event-stream');
        const lastEventId = parser.getLastEventId();
        if (lastEventId) headers.set('Last-Event-ID', lastEventId);
        if (options.body !== undefined) headers.set('Content-Type', 'application/json');

        const response = await doFetch(url, {
          method: options.method ?? 'GET',
          headers,
          body: options.body === undefined ? undefined : JSON.stringify(options.body),
          signal,
          credentials: 'same-origin',
        });

        if (response.status >= 400 && response.status < 500) {
          fail(new AppError(response.status === 401 ? 'UNAUTHORIZED' : 'VALIDATION', 'Stream rejected', { status: response.status }));
          return;
        }
        if (!response.ok || !response.body) throw new AppError('SERVER', 'Stream unavailable', { status: response.status });

        retries = 0;
        options.onOpen?.();
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          parser.push(value);
        }
        if (options.reconnect === false) return;
      } catch (error) {
        if (isAborted()) return;
        if (options.reconnect === false || retries >= maxRetries) {
          fail(error instanceof AppError ? error : new AppError('NETWORK', 'Stream failed', { cause: error }));
          return;
        }
      }
      retries += 1;
      const delay = Math.min(retryMs * 2 ** Math.max(0, retries - 1), 30_000);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, delay);
        signal.addEventListener('abort', () => {
          clearTimeout(timer);
          resolve();
        }, { once: true });
      });
    }
  };

  void run();
  return () => {
    controller.abort();
  };
}

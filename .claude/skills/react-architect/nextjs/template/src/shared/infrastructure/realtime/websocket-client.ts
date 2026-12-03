import { z } from 'zod';

export type ConnectionStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed';

const envelopeSchema = z.object({
  topic: z.string(),
  type: z.string(),
  payload: z.unknown(),
});

export type RealtimeMessage = z.infer<typeof envelopeSchema>;
type MessageHandler = (message: RealtimeMessage) => void;

export type WebSocketClient = {
  subscribe: (topic: string, handler: MessageHandler) => () => void;
  send: (message: { type: string; topic?: string; payload?: unknown }) => void;
  getStatus: () => ConnectionStatus;
  onStatusChange: (listener: () => void) => () => void;
  close: () => void;
};

export type WebSocketClientConfig = {
  /** Called before every (re)connect, e.g. to fetch a short-lived ticket from the BFF. */
  url: () => string | Promise<string>;
  heartbeatMs?: number;
  maxBackoffMs?: number;
  maxOutbox?: number;
  WebSocketImpl?: typeof WebSocket;
};

/**
 * One connection per tab, shared by all features. Topics are ref-counted:
 * the first handler subscribes, the last one unsubscribes, no topics closes the socket.
 * Wire protocol: client sends {type:'subscribe'|'unsubscribe'|'ping', topic?}; server sends {topic,type,payload}.
 */
export function createWebSocketClient(config: WebSocketClientConfig): WebSocketClient {
  const heartbeatMs = config.heartbeatMs ?? 25_000;
  const maxBackoffMs = config.maxBackoffMs ?? 30_000;
  const maxOutbox = config.maxOutbox ?? 100;

  let socket: WebSocket | null = null;
  let status: ConnectionStatus = 'idle';
  let attempt = 0;
  let connecting = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  let heartbeatTimer: ReturnType<typeof setInterval> | undefined;
  let lastMessageAt = 0;

  const topics = new Map<string, Set<MessageHandler>>();
  const statusListeners = new Set<() => void>();
  const outbox: string[] = [];

  const setStatus = (next: ConnectionStatus) => {
    if (status === next) return;
    status = next;
    statusListeners.forEach((listener) => {
      listener();
    });
  };

  const sendRaw = (data: string) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(data);
    else if (outbox.length < maxOutbox) outbox.push(data);
  };

  const stopHeartbeat = () => {
    clearInterval(heartbeatTimer);
    heartbeatTimer = undefined;
  };

  const startHeartbeat = (ws: WebSocket) => {
    stopHeartbeat();
    heartbeatTimer = setInterval(() => {
      if (Date.now() - lastMessageAt > heartbeatMs * 2) {
        ws.close(4000, 'heartbeat timeout'); // half-open connection: force a reconnect
        return;
      }
      ws.send(JSON.stringify({ type: 'ping' }));
    }, heartbeatMs);
  };

  const scheduleReconnect = () => {
    const base = Math.min(maxBackoffMs, 500 * 2 ** attempt);
    const delay = base / 2 + Math.random() * (base / 2);
    attempt += 1;
    setStatus('reconnecting');
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => void connect(), delay);
  };

  async function connect(): Promise<void> {
    if (typeof window === 'undefined' || socket || connecting || topics.size === 0) return;
    connecting = true;
    setStatus(attempt === 0 ? 'connecting' : 'reconnecting');

    let url: string;
    try {
      url = await config.url();
    } catch {
      connecting = false;
      scheduleReconnect();
      return;
    }
    connecting = false;
    if (topics.size === 0) {
      setStatus('closed');
      return;
    }

    const ws = new (config.WebSocketImpl ?? WebSocket)(url);
    socket = ws;

    ws.onopen = () => {
      attempt = 0;
      lastMessageAt = Date.now();
      setStatus('open');
      for (const topic of topics.keys()) ws.send(JSON.stringify({ type: 'subscribe', topic }));
      outbox.splice(0).forEach((data) => {
        ws.send(data);
      });
      startHeartbeat(ws);
    };

    ws.onmessage = (event: MessageEvent) => {
      lastMessageAt = Date.now();
      if (typeof event.data !== 'string') return;
      let json: unknown;
      try {
        json = JSON.parse(event.data);
      } catch {
        return;
      }
      const parsed = envelopeSchema.safeParse(json);
      if (!parsed.success) return;
      topics.get(parsed.data.topic)?.forEach((handler) => {
        handler(parsed.data);
      });
    };

    ws.onclose = () => {
      stopHeartbeat();
      if (socket === ws) socket = null;
      if (topics.size === 0) setStatus('closed');
      else scheduleReconnect();
    };

    ws.onerror = () => {
      ws.close();
    };
  }

  const closeSocket = () => {
    clearTimeout(reconnectTimer);
    stopHeartbeat();
    const ws = socket;
    socket = null;
    ws?.close(1000, 'client closed');
    attempt = 0;
    setStatus('closed');
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      if (topics.size > 0 && !socket) {
        attempt = 0;
        clearTimeout(reconnectTimer);
        void connect();
      }
    });
  }

  return {
    subscribe(topic, handler) {
      let handlers = topics.get(topic);
      if (!handlers) {
        handlers = new Set();
        topics.set(topic, handlers);
        if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'subscribe', topic }));
      }
      handlers.add(handler);
      void connect();

      return () => {
        const current = topics.get(topic);
        if (!current) return;
        current.delete(handler);
        if (current.size > 0) return;
        topics.delete(topic);
        if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'unsubscribe', topic }));
        if (topics.size === 0) closeSocket();
      };
    },
    send(message) {
      sendRaw(JSON.stringify(message));
    },
    getStatus: () => status,
    onStatusChange(listener) {
      statusListeners.add(listener);
      return () => statusListeners.delete(listener);
    },
    close() {
      topics.clear();
      closeSocket();
    },
  };
}

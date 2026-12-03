import type { RealtimeMessage, WebSocketClient } from '@/shared/infrastructure/realtime/websocket-client';

export type FakeWebSocketClient = WebSocketClient & {
  emit: (message: RealtimeMessage) => void;
  sent: unknown[];
  reset: () => void;
};

export function createFakeWebSocketClient(): FakeWebSocketClient {
  const topics = new Map<string, Set<(message: RealtimeMessage) => void>>();
  const sent: unknown[] = [];

  return {
    subscribe(topic, handler) {
      const handlers = topics.get(topic) ?? new Set();
      handlers.add(handler);
      topics.set(topic, handlers);
      return () => {
        handlers.delete(handler);
      };
    },
    send(message) {
      sent.push(message);
    },
    getStatus: () => 'open',
    onStatusChange: () => () => undefined,
    close() {
      topics.clear();
    },
    emit(message) {
      topics.get(message.topic)?.forEach((handler) => {
        handler(message);
      });
    },
    sent,
    reset() {
      topics.clear();
      sent.length = 0;
    },
  };
}

/** Swapped in for the real realtime client by vitest.setup.ts; tests import it to emit server events. */
export const fakeRealtimeClient = createFakeWebSocketClient();

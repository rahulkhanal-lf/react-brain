import { z } from 'zod';
import { apiClient } from '@/shared/infrastructure/http/api-client';
import { createWebSocketClient } from '@/shared/infrastructure/realtime/websocket-client';

const ticketSchema = z.object({ url: z.string() });

// The API issues a short-lived, single-use ticket URL before every (re)connect, authenticated by the session cookie.
export const realtimeClient = createWebSocketClient({
  url: async () => (await apiClient.post('/realtime/ticket', { schema: ticketSchema })).url,
});

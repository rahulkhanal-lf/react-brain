import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';
import { fakeRealtimeClient } from '@/shared/testing/fake-websocket-client';
import { server } from '@/shared/testing/msw-server';

// No real sockets in tests: features get a fake client that tests can drive with fakeRealtimeClient.emit().
vi.mock('@/shared/infrastructure/realtime/realtime-client', async () => ({
  realtimeClient: (await import('@/shared/testing/fake-websocket-client')).fakeRealtimeClient,
}));

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

afterEach(() => {
  server.resetHandlers();
  fakeRealtimeClient.reset();
  cleanup();
});

afterAll(() => {
  server.close();
});

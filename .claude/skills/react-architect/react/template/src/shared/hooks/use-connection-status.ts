import { useSyncExternalStore } from 'react';
import type { ConnectionStatus } from '@/shared/infrastructure/realtime/websocket-client';
import { realtimeClient } from '@/shared/infrastructure/realtime/realtime-client';

export function useConnectionStatus(): ConnectionStatus {
  return useSyncExternalStore(realtimeClient.onStatusChange, realtimeClient.getStatus, () => 'idle');
}

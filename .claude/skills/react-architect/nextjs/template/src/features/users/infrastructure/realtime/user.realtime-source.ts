import { z } from 'zod';
import type { WebSocketClient } from '@/shared/infrastructure/realtime/websocket-client';
import type { UserEventsSource } from '@/features/users/application/ports/user-events.source';
import { toUserId } from '@/features/users/domain/entities/user.entity';
import type { UserEvent } from '@/features/users/domain/events/user.events';
import { userDtoSchema } from '@/features/users/infrastructure/dtos/user.dto';
import { toUser } from '@/features/users/infrastructure/mappers/user.mapper';

const userEventDtoSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('user.created'), payload: userDtoSchema }),
  z.object({ type: z.literal('user.updated'), payload: userDtoSchema }),
  z.object({ type: z.literal('user.deleted'), payload: z.object({ id: z.string() }) }),
]);
type UserEventDto = z.infer<typeof userEventDtoSchema>;

const toUserEvent = (dto: UserEventDto): UserEvent => {
  switch (dto.type) {
    case 'user.created':
      return { type: 'user.created', user: toUser(dto.payload) };
    case 'user.updated':
      return { type: 'user.updated', user: toUser(dto.payload) };
    case 'user.deleted':
      return { type: 'user.deleted', userId: toUserId(dto.payload.id) };
    default:
      return dto satisfies never;
  }
};

export const createUserRealtimeSource = (
  client: WebSocketClient,
  onContractViolation: (error: z.ZodError) => void = (error) => {
    console.warn('[users] dropped invalid realtime message', error.issues);
  },
): UserEventsSource => ({
  subscribe: (listener) =>
    client.subscribe('users', (message) => {
      const parsed = userEventDtoSchema.safeParse(message);
      if (!parsed.success) {
        onContractViolation(parsed.error);
        return;
      }
      listener(toUserEvent(parsed.data));
    }),
});

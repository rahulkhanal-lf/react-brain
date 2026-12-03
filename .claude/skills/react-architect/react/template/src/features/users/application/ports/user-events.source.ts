import type { UserEvent } from '@/features/users/domain/events/user.events';

export interface UserEventsSource {
  subscribe(listener: (event: UserEvent) => void): () => void;
}

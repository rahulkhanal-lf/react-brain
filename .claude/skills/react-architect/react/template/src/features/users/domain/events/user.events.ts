import type { User, UserId } from '@/features/users/domain/entities/user.entity';

export type UserEvent =
  | { type: 'user.created'; user: User }
  | { type: 'user.updated'; user: User }
  | { type: 'user.deleted'; userId: UserId };

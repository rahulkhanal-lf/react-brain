import type { Brand } from '@/shared/domain/brand';

export type UserId = Brand<string, 'UserId'>;
export const toUserId = (value: string): UserId => value as UserId;

export const USER_ROLES = ['admin', 'member', 'viewer'] as const;
export type UserRole = (typeof USER_ROLES)[number];
export const isUserRole = (value: string): value is UserRole => (USER_ROLES as readonly string[]).includes(value);

export const USER_STATUSES = ['active', 'invited', 'suspended'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export type User = {
  readonly id: UserId;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  createdAt: Date;
};

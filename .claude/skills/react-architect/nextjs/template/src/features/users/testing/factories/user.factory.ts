import { toUserId, type User } from '@/features/users/domain/entities/user.entity';
import type { UserDto } from '@/features/users/infrastructure/dtos/user.dto';
import { toUserDto } from '@/features/users/infrastructure/mappers/user.mapper';

let sequence = 0;

export function buildUser(overrides: Partial<User> = {}): User {
  sequence += 1;
  return {
    id: toUserId(`user-${String(sequence)}`),
    name: `User ${String(sequence)}`,
    email: `user${String(sequence)}@example.com`,
    role: 'viewer',
    status: 'active',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

export const buildUserDto = (overrides: Partial<UserDto> = {}): UserDto => ({ ...toUserDto(buildUser()), ...overrides });

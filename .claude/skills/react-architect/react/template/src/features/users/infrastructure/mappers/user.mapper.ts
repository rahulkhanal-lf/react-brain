import type { Page } from '@/shared/domain/pagination';
import type { ListUsersParams } from '@/features/users/application/ports/user.repository';
import { toUserId, type User } from '@/features/users/domain/entities/user.entity';
import type { ListUsersQueryDto, UserDto, UserPageDto } from '@/features/users/infrastructure/dtos/user.dto';

export const toUser = (dto: UserDto): User => ({
  id: toUserId(dto.id),
  name: dto.name,
  email: dto.email,
  role: dto.role,
  status: dto.status,
  createdAt: new Date(dto.createdAt),
});

export const toUserDto = (user: User): UserDto => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  status: user.status,
  createdAt: user.createdAt.toISOString(),
});

export const toUserPage = (dto: UserPageDto): Page<User> => ({ ...dto, items: dto.items.map(toUser) });

export const toUserPageDto = (page: Page<User>): UserPageDto => ({ ...page, items: page.items.map(toUserDto) });

export const toListUsersQueryDto = (params: ListUsersParams): ListUsersQueryDto => ({
  page: params.page,
  pageSize: params.pageSize,
  search: params.search,
  sortBy: params.sort?.field,
  sortDir: params.sort?.direction,
});

export const fromListUsersQueryDto = (dto: ListUsersQueryDto): ListUsersParams => ({
  page: dto.page,
  pageSize: dto.pageSize,
  ...(dto.search ? { search: dto.search } : {}),
  ...(dto.sortBy ? { sort: { field: dto.sortBy, direction: dto.sortDir ?? 'asc' } } : {}),
});

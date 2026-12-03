import type { Page, PageParams, Sort } from '@/shared/domain/pagination';
import type { User, UserId, UserRole } from '@/features/users/domain/entities/user.entity';

export const USER_SORT_FIELDS = ['name', 'createdAt'] as const;
export type UserSortField = (typeof USER_SORT_FIELDS)[number];
export const isUserSortField = (value: string): value is UserSortField =>
  (USER_SORT_FIELDS as readonly string[]).includes(value);

export type ListUsersParams = PageParams & {
  search?: string;
  sort?: Sort<UserSortField>;
};

export interface UserRepository {
  list(params: ListUsersParams, signal?: AbortSignal): Promise<Page<User>>;
  getById(id: UserId, signal?: AbortSignal): Promise<User>;
  getCurrent(signal?: AbortSignal): Promise<User>;
  updateRole(id: UserId, role: UserRole): Promise<User>;
}

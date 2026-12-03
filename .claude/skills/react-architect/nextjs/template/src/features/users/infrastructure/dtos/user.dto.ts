import { z } from 'zod';
import { SORT_DIRECTIONS } from '@/shared/domain/pagination';
import { USER_SORT_FIELDS } from '@/features/users/application/ports/user.repository';
import { USER_ROLES, USER_STATUSES } from '@/features/users/domain/entities/user.entity';

// The browser <-> BFF contract (owned by this app). The upstream service's own contract lives in
// infrastructure/repositories/user.upstream-repository.ts and never reaches the browser.

export const userDtoSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  email: z.string(),
  role: z.enum(USER_ROLES),
  status: z.enum(USER_STATUSES),
  createdAt: z.string(),
});
export type UserDto = z.infer<typeof userDtoSchema>;

export const userPageDtoSchema = z.object({
  items: z.array(userDtoSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type UserPageDto = z.infer<typeof userPageDtoSchema>;

export const listUsersQueryDtoSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).optional(),
  sortBy: z.enum(USER_SORT_FIELDS).optional(),
  sortDir: z.enum(SORT_DIRECTIONS).optional(),
});
export type ListUsersQueryDto = z.infer<typeof listUsersQueryDtoSchema>;

export const updateUserRoleDtoSchema = z.object({ role: z.enum(USER_ROLES) });
export type UpdateUserRoleDto = z.infer<typeof updateUserRoleDtoSchema>;

// Client-safe public API. Everything outside this feature imports from @/features/users (or @/features/users/server).
export { userQueries } from '@/features/users/composition';
export { USER_ROLES, type User, type UserId, type UserRole, type UserStatus } from '@/features/users/domain/entities/user.entity';
export { canChangeRole } from '@/features/users/domain/rules/user.rules';
export { UsersTable } from '@/features/users/presentation/components/users-table/users-table';
export { useChangeUserRole } from '@/features/users/presentation/hooks/use-change-user-role';
export { userKeys } from '@/features/users/presentation/queries/user.queries';
export { loadUsersSearchParams, toListUsersParams, usersSearchParams } from '@/features/users/presentation/search-params/user.search-params';

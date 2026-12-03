import {
  createLoader,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  type inferParserType,
} from 'nuqs/server';
import { SORT_DIRECTIONS } from '@/shared/domain/pagination';
import { USER_SORT_FIELDS, type ListUsersParams } from '@/features/users/application/ports/user.repository';

// No 'use client' and imported from 'nuqs/server': shared by Server Components (prefetch) and client hooks,
// so both build identical ListUsersParams and therefore identical Query keys.
export const usersSearchParams = {
  page: parseAsInteger.withDefault(1),
  pageSize: parseAsInteger.withDefault(20),
  search: parseAsString.withDefault(''),
  sortBy: parseAsStringLiteral(USER_SORT_FIELDS),
  sortDir: parseAsStringLiteral(SORT_DIRECTIONS).withDefault('asc'),
};

export type UsersSearchParams = inferParserType<typeof usersSearchParams>;

export const loadUsersSearchParams = createLoader(usersSearchParams);

export const toListUsersParams = (params: UsersSearchParams): ListUsersParams => ({
  page: Math.max(1, params.page),
  pageSize: Math.min(100, Math.max(1, params.pageSize)),
  ...(params.search ? { search: params.search } : {}),
  ...(params.sortBy ? { sort: { field: params.sortBy, direction: params.sortDir } } : {}),
});

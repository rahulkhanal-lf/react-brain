import { bff } from '@/server/bff';
import {
  fromListUsersQueryDto,
  getServerUserUseCases,
  listUsersQueryDtoSchema,
  toUserPageDto,
} from '@/features/users/server';

export const GET = bff({ query: listUsersQueryDtoSchema }, async ({ query, request }) => {
  const users = await getServerUserUseCases();
  return toUserPageDto(await users.listUsers(fromListUsersQueryDto(query), request.signal));
});

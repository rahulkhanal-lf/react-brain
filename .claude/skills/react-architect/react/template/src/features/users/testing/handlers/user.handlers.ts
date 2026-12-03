import { http, HttpResponse } from 'msw';
import { isAppError } from '@/shared/domain/errors';
import { toUserId, type User } from '@/features/users/domain/entities/user.entity';
import { listUsersQueryDtoSchema, updateUserRoleDtoSchema } from '@/features/users/infrastructure/dtos/user.dto';
import { fromListUsersQueryDto, toUserDto, toUserPageDto } from '@/features/users/infrastructure/mappers/user.mapper';
import { createInMemoryUserRepository } from '@/features/users/testing/fakes/in-memory-user.repository';
import { buildUser } from '@/features/users/testing/factories/user.factory';

type Options = { users?: User[]; me?: User };

const errorResponse = (error: unknown) =>
  isAppError(error)
    ? HttpResponse.json({ error: { code: error.code, message: error.message } }, { status: error.status ?? 500 })
    : HttpResponse.json({ error: { code: 'UNKNOWN', message: 'Unexpected' } }, { status: 500 });

/** A stateful fake of the backend's /api/users contract: a PATCH is visible to the next GET. */
export function userHandlers({ users = [buildUser({ role: 'admin' }), buildUser()], me = users[0] }: Options = {}) {
  const repository = createInMemoryUserRepository(users, me?.id);

  return [
    http.get('*/api/users/me', async () => {
      try {
        return HttpResponse.json(toUserDto(await repository.getCurrent()));
      } catch (error) {
        return errorResponse(error);
      }
    }),
    http.get('*/api/users', async ({ request }) => {
      const query = listUsersQueryDtoSchema.parse(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json(toUserPageDto(await repository.list(fromListUsersQueryDto(query))));
    }),
    http.get('*/api/users/:id', async ({ params }) => {
      try {
        return HttpResponse.json(toUserDto(await repository.getById(toUserId(String(params.id)))));
      } catch (error) {
        return errorResponse(error);
      }
    }),
    http.patch('*/api/users/:id/role', async ({ params, request }) => {
      const { role } = updateUserRoleDtoSchema.parse(await request.json());
      return HttpResponse.json(toUserDto(await repository.updateRole(toUserId(String(params.id)), role)));
    }),
  ];
}

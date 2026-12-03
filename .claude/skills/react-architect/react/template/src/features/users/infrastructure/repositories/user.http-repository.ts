import type { HttpClient } from '@/shared/infrastructure/http/http-client';
import type { UserRepository } from '@/features/users/application/ports/user.repository';
import { userDtoSchema, userPageDtoSchema, type UpdateUserRoleDto } from '@/features/users/infrastructure/dtos/user.dto';
import { toListUsersQueryDto, toUser, toUserPage } from '@/features/users/infrastructure/mappers/user.mapper';

export const createUserHttpRepository = (http: HttpClient): UserRepository => ({
  async list(params, signal) {
    const dto = await http.get('/users', { schema: userPageDtoSchema, query: toListUsersQueryDto(params), signal });
    return toUserPage(dto);
  },

  async getById(id, signal) {
    return toUser(await http.get(`/users/${encodeURIComponent(id)}`, { schema: userDtoSchema, signal }));
  },

  async getCurrent(signal) {
    return toUser(await http.get('/users/me', { schema: userDtoSchema, signal }));
  },

  async updateRole(id, role) {
    const body: UpdateUserRoleDto = { role };
    return toUser(await http.patch(`/users/${encodeURIComponent(id)}/role`, { schema: userDtoSchema, body }));
  },
});

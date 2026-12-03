import { z } from 'zod';
import { bff } from '@/server/bff';
import { getServerUserUseCases, toUserDto, toUserId, updateUserRoleDtoSchema } from '@/features/users/server';

export const PATCH = bff(
  { params: z.object({ id: z.string().min(1) }), body: updateUserRoleDtoSchema },
  async ({ params, body, session }) => {
    const users = await getServerUserUseCases();
    const [actor, target] = await Promise.all([
      users.getUser(toUserId(session.userId)),
      users.getUser(toUserId(params.id)),
    ]);
    // Same use case as the browser: the domain rule is enforced server-side, where it matters.
    return toUserDto(await users.changeUserRole({ actor, target, role: body.role }));
  },
);

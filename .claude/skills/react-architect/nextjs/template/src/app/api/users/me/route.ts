import { bff } from '@/server/bff';
import { getServerUserUseCases, toUserDto } from '@/features/users/server';

export const GET = bff({}, async ({ request }) => {
  const users = await getServerUserUseCases();
  return toUserDto(await users.getCurrentUser(request.signal));
});

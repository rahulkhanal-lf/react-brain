import 'server-only';
import { cache } from 'react';
import { createUpstreamClient } from '@/server/upstream-client';
import { makeUserUseCases } from '@/features/users/application/use-cases/user.use-cases';
import { createUserUpstreamRepository } from '@/features/users/infrastructure/repositories/user.upstream-repository';
import { makeUserQueries } from '@/features/users/presentation/queries/user.queries';

// Server composition root: same use cases, upstream adapter, per-request session. Deduped per request.
export const getServerUserUseCases = cache(async () =>
  makeUserUseCases(createUserUpstreamRepository(await createUpstreamClient())),
);

export const getServerUserQueries = cache(async () => makeUserQueries(await getServerUserUseCases()));

import { apiClient } from '@/shared/infrastructure/http/api-client';
import { realtimeClient } from '@/shared/infrastructure/realtime/realtime-client';
import { makeUserUseCases } from '@/features/users/application/use-cases/user.use-cases';
import { createUserHttpRepository } from '@/features/users/infrastructure/repositories/user.http-repository';
import { createUserRealtimeSource } from '@/features/users/infrastructure/realtime/user.realtime-source';
import { makeUserQueries } from '@/features/users/presentation/queries/user.queries';

// Client composition root: the only place that knows which adapters the browser uses.
export const userUseCases = makeUserUseCases(createUserHttpRepository(apiClient));
export const userQueries = makeUserQueries(userUseCases);
export const userEvents = createUserRealtimeSource(realtimeClient);

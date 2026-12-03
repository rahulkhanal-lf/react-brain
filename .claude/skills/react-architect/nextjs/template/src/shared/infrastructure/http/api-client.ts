import { createHttpClient } from '@/shared/infrastructure/http/http-client';

// The browser only talks to the BFF (app/api/*) on its own origin. Upstream URLs and tokens never reach it.
export const apiClient = createHttpClient({ baseUrl: '/api' });

import { clientEnv } from '@/shared/infrastructure/env/client-env';
import { createHttpClient } from '@/shared/infrastructure/http/http-client';

// The browser calls the backend API directly. Auth is an httpOnly session cookie set by the API
// (credentials: 'include' + CORS with credentials on the API). Never keep tokens in localStorage.
export const apiClient = createHttpClient({ baseUrl: clientEnv.VITE_API_URL, credentials: 'include' });

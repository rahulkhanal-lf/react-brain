import { z } from 'zod';

// Everything prefixed VITE_ is bundled into public JavaScript: never put secrets here.
export const clientEnv = z
  .object({
    VITE_API_URL: z.url(),
  })
  .parse(import.meta.env);

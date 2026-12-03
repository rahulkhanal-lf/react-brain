import 'server-only';
import { z } from 'zod';

export const serverEnv = z
  .object({
    UPSTREAM_API_URL: z.url(),
    SESSION_SECRET: z
      .string()
      .refine((value) => Buffer.from(value, 'base64').length === 32, {
        error: 'SESSION_SECRET must be 32 random bytes, base64-encoded (openssl rand -base64 32)',
      }),
    REALTIME_URL: z.url().optional(),
  })
  .parse(process.env);

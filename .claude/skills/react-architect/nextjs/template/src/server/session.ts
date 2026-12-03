import 'server-only';
import { EncryptJWT, jwtDecrypt } from 'jose';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { serverEnv } from '@/server/env';

const SESSION_COOKIE = 'session';
const MAX_AGE_SECONDS = 60 * 60 * 8;

const sessionSchema = z.object({
  userId: z.string(),
  accessToken: z.string(),
  expiresAt: z.number(), // epoch ms of the upstream access token
});
export type Session = z.infer<typeof sessionSchema>;

const key = () => new Uint8Array(Buffer.from(serverEnv.SESSION_SECRET, 'base64'));

/** Encrypted (JWE), httpOnly cookie: tokens never reach browser JavaScript. */
export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtDecrypt(token, key());
    const session = sessionSchema.safeParse(payload);
    return session.success && session.data.expiresAt > Date.now() ? session.data : null;
  } catch {
    return null;
  }
}

export async function createSession(session: Session): Promise<void> {
  const token = await new EncryptJWT({ ...session })
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .setIssuedAt()
    .setExpirationTime(`${String(MAX_AGE_SECONDS)}s`)
    .encrypt(key());

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function deleteSession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

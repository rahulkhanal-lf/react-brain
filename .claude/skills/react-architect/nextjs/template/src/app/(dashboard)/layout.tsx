import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { getSession } from '@/server/session';

// Private area: never indexed, never in the sitemap. The session check here is a UX redirect;
// every BFF route handler and Server Action checks auth again.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) redirect('/login');
  return children;
}

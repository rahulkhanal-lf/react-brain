import type { Metadata } from 'next';

// Public but not worth indexing. The sign-in form posts to a BFF route that sets the session cookie.
export const metadata: Metadata = { title: 'Sign in', robots: { index: false, follow: true } };

export default function LoginPage() {
  return (
    <main className="container mx-auto py-8">
      <h1 className="text-2xl font-semibold">Sign in</h1>
    </main>
  );
}

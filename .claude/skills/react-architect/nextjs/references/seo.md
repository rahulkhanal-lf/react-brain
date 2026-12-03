# SEO for public routes (Next.js)

Do all of this for `(marketing)` and other public routes. Skip it for dashboards, which get `noindex` and stay out of the sitemap.

## Metadata

```tsx
// app/layout.tsx
export const metadata: Metadata = {
  metadataBase: new URL(clientEnv.NEXT_PUBLIC_APP_URL),
  title: { default: 'Acme', template: '%s · Acme' },
  description: 'One-sentence value proposition, 150-160 characters.',
  openGraph: { type: 'website', siteName: 'Acme', locale: 'en_US' },
  twitter: { card: 'summary_large_image' },
};

// app/(marketing)/products/[slug]/page.tsx
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getServerProductUseCases().then((p) => p.getBySlug(slug)); // cache()-deduped with the page
  if (!product) return { title: 'Not found', robots: { index: false } };
  return {
    title: product.name,
    description: product.summary,
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: { title: product.name, description: product.summary, images: [product.imageUrl] },
  };
}
```

- Every indexable page needs a unique `title`, a `description` and a `canonical`. Canonical URLs strip tracking parameters and sort, filter and pagination variants that shouldn't be indexed separately.
- Use generated OG images (`opengraph-image.tsx` with `ImageResponse`) for dynamic pages.
- For i18n, set `alternates.languages` (hreflang) for every locale.

## `app/sitemap.ts`

```ts
import type { MetadataRoute } from 'next';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = clientEnv.NEXT_PUBLIC_APP_URL;
  const products = await (await getServerProductUseCases()).listPublishedSlugs();
  return [
    { url: `${base}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${base}/pricing`, changeFrequency: 'monthly', priority: 0.8 },
    ...products.map((p) => ({ url: `${base}/products/${p.slug}`, lastModified: p.updatedAt })),
  ];
}
```

- Include only canonical, indexable, public URLs. Never include dashboard, auth or API routes.
- Above 50,000 URLs, split with `generateSitemaps()`.

## `app/robots.ts`

```ts
export default function robots(): MetadataRoute.Robots {
  const base = clientEnv.NEXT_PUBLIC_APP_URL;
  const isProduction = process.env.VERCEL_ENV === 'production' || process.env.APP_ENV === 'production';
  return {
    rules: isProduction
      ? [{ userAgent: '*', allow: '/', disallow: ['/api/', '/dashboard/', '/login', '/register'] }]
      : [{ userAgent: '*', disallow: '/' }],         // never index preview or staging
    sitemap: `${base}/sitemap.xml`,
  };
}
```

`robots.txt` only blocks crawling. Pages that must never appear in search results also need `robots: { index: false }` metadata, which the dashboard layout sets.

## Structured data and page quality

- Add JSON-LD (`Organization`, `Product`, `Article`, `BreadcrumbList`, `FAQPage`) with `<script type="application/ld+json">`. Escape the JSON: `JSON.stringify(data).replace(/</g, '\\u003c')`.
- Use semantic HTML: one `<h1>`, an ordered heading hierarchy, `<main>`, `<nav>`, `<article>`, descriptive link text.
- Core Web Vitals:
  - `next/image` with explicit `sizes` and `priority` on the LCP image
  - `next/font` (no layout shift)
  - `next/script` with `strategy="lazyOnload"` for third parties
  - no client-side-only rendering of primary content
  - minimal `'use client'` surface
- Content that should rank must be in the server-rendered HTML. Never fetch it client-side only.

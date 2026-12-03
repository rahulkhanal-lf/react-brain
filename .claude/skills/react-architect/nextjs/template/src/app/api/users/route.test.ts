// @vitest-environment node
import { http, HttpResponse } from 'msw';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSession } from '@/server/session';
import { server } from '@/shared/testing/msw-server';
import { GET } from '@/app/api/users/route';

vi.mock('@/server/session', () => ({ getSession: vi.fn() }));

const UPSTREAM = 'https://upstream.test'; // UPSTREAM_API_URL in vitest.config.ts test.env
const context = { params: Promise.resolve({}) };

const upstreamUser = {
  user_id: 'u-2',
  full_name: 'Ada Lovelace',
  email_address: 'ada@example.com',
  role: 'member',
  state: 'ACTIVE',
  created_at: '2026-01-02T03:04:05.000Z',
};

beforeEach(() => {
  vi.mocked(getSession).mockResolvedValue({ userId: 'u-1', accessToken: 'token-123', expiresAt: Date.now() + 60_000 });
});

describe('GET /api/users', () => {
  it('maps the upstream contract to the browser DTO and forwards the bearer token', async () => {
    let upstreamRequest: Request | undefined;
    server.use(
      http.get(`${UPSTREAM}/v1/users`, ({ request }) => {
        upstreamRequest = request;
        return HttpResponse.json({ data: [upstreamUser], meta: { total: 1, page: 2, per_page: 10 } });
      }),
    );

    const response = await GET(new NextRequest('http://localhost/api/users?page=2&pageSize=10&search=ada&sortBy=name&sortDir=desc'), context);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      items: [
        {
          id: 'u-2',
          name: 'Ada Lovelace',
          email: 'ada@example.com',
          role: 'member',
          status: 'active',
          createdAt: '2026-01-02T03:04:05.000Z',
        },
      ],
      total: 1,
      page: 2,
      pageSize: 10,
    });
    expect(upstreamRequest?.headers.get('authorization')).toBe('Bearer token-123');
    expect(Object.fromEntries(new URL(upstreamRequest?.url ?? '').searchParams)).toEqual({
      page: '2',
      per_page: '10',
      q: 'ada',
      order_by: 'name:desc',
    });
  });

  it('rejects unauthenticated requests without calling upstream', async () => {
    vi.mocked(getSession).mockResolvedValue(null);

    const response = await GET(new NextRequest('http://localhost/api/users'), context);

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
  });

  it('rejects invalid query params with 422 and details', async () => {
    const response = await GET(new NextRequest('http://localhost/api/users?pageSize=1000'), context);

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION', details: expect.any(Array) as unknown } });
  });

  it('hides upstream failures behind a generic 502', async () => {
    server.use(http.get(`${UPSTREAM}/v1/users`, () => HttpResponse.json({ message: 'pg: connection refused' }, { status: 500 })));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await GET(new NextRequest('http://localhost/api/users'), context);

    expect(response.status).toBe(502);
    expect(JSON.stringify(await response.json())).not.toContain('pg:');
  });

  it('treats an upstream contract change as a 502, not a crash', async () => {
    server.use(http.get(`${UPSTREAM}/v1/users`, () => HttpResponse.json({ data: [{ id: 1 }] })));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await GET(new NextRequest('http://localhost/api/users'), context);

    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ error: { code: 'CONTRACT' } });
  });
});

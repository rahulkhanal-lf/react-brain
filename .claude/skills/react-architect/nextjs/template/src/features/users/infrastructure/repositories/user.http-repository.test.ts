import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { createHttpClient } from '@/shared/infrastructure/http/http-client';
import { server } from '@/shared/testing/msw-server';
import { toUserId } from '@/features/users/domain/entities/user.entity';
import { buildUserDto } from '@/features/users/testing/factories/user.factory';
import { createUserHttpRepository } from '@/features/users/infrastructure/repositories/user.http-repository';

const repository = createUserHttpRepository(createHttpClient({ baseUrl: '/api' }));

describe('createUserHttpRepository', () => {
  it('sends list params as query string and maps DTOs to domain users', async () => {
    let requestedUrl: URL | undefined;
    const dto = buildUserDto({ name: 'Ada', createdAt: '2026-01-02T03:04:05.000Z' });
    server.use(
      http.get('*/api/users', ({ request }) => {
        requestedUrl = new URL(request.url);
        return HttpResponse.json({ items: [dto], total: 1, page: 2, pageSize: 10 });
      }),
    );

    const page = await repository.list({ page: 2, pageSize: 10, search: 'ad', sort: { field: 'name', direction: 'desc' } });

    expect(Object.fromEntries(requestedUrl?.searchParams ?? [])).toEqual({
      page: '2',
      pageSize: '10',
      search: 'ad',
      sortBy: 'name',
      sortDir: 'desc',
    });
    expect(page.items[0]).toMatchObject({ name: 'Ada', createdAt: new Date('2026-01-02T03:04:05.000Z') });
  });

  it('maps HTTP errors to AppError codes, preserving the BFF error code', async () => {
    server.use(
      http.get('*/api/users/:id', () =>
        HttpResponse.json({ error: { code: 'NOT_FOUND', message: 'No such user' } }, { status: 404 }),
      ),
    );

    await expect(repository.getById(toUserId('missing'))).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'No such user',
    });
  });

  it('throws a CONTRACT error when the response does not match the schema', async () => {
    server.use(http.get('*/api/users/me', () => HttpResponse.json({ id: 1, name: null })));

    await expect(repository.getCurrent()).rejects.toMatchObject({ code: 'CONTRACT' });
  });
});

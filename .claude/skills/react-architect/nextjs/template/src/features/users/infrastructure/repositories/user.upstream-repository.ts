import 'server-only';
import { z } from 'zod';
import type { HttpClient } from '@/shared/infrastructure/http/http-client';
import type { UserRepository } from '@/features/users/application/ports/user.repository';
import { toUserId, USER_ROLES, type User, type UserStatus } from '@/features/users/domain/entities/user.entity';

// Next.js only: the upstream service's contract, as the BFF sees it. Never exposed to the browser.

const UPSTREAM_STATES = ['ACTIVE', 'INVITED', 'SUSPENDED'] as const;

const upstreamUserSchema = z.object({
  user_id: z.string(),
  full_name: z.string(),
  email_address: z.string(),
  role: z.enum(USER_ROLES),
  state: z.enum(UPSTREAM_STATES),
  created_at: z.string(),
});
type UpstreamUser = z.infer<typeof upstreamUserSchema>;

const upstreamUserListSchema = z.object({
  data: z.array(upstreamUserSchema),
  meta: z.object({ total: z.number(), page: z.number(), per_page: z.number() }),
});

const STATUS_FROM_UPSTREAM = {
  ACTIVE: 'active',
  INVITED: 'invited',
  SUSPENDED: 'suspended',
} as const satisfies Record<(typeof UPSTREAM_STATES)[number], UserStatus>;

const toUser = (upstream: UpstreamUser): User => ({
  id: toUserId(upstream.user_id),
  name: upstream.full_name,
  email: upstream.email_address,
  role: upstream.role,
  status: STATUS_FROM_UPSTREAM[upstream.state],
  createdAt: new Date(upstream.created_at),
});

export const createUserUpstreamRepository = (http: HttpClient): UserRepository => ({
  async list(params, signal) {
    const response = await http.get('/v1/users', {
      schema: upstreamUserListSchema,
      query: {
        page: params.page,
        per_page: params.pageSize,
        q: params.search,
        order_by: params.sort ? `${params.sort.field}:${params.sort.direction}` : undefined,
      },
      signal,
    });
    return {
      items: response.data.map(toUser),
      total: response.meta.total,
      page: response.meta.page,
      pageSize: response.meta.per_page,
    };
  },

  async getById(id, signal) {
    return toUser(await http.get(`/v1/users/${encodeURIComponent(id)}`, { schema: upstreamUserSchema, signal }));
  },

  async getCurrent(signal) {
    return toUser(await http.get('/v1/me', { schema: upstreamUserSchema, signal }));
  },

  async updateRole(id, role) {
    return toUser(
      await http.patch(`/v1/users/${encodeURIComponent(id)}`, { schema: upstreamUserSchema, body: { role } }),
    );
  },
});

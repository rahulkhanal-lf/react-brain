import { describe, expect, it } from 'vitest';
import { buildUser } from '@/features/users/testing/factories/user.factory';
import { assertCanChangeRole, canChangeRole } from '@/features/users/domain/rules/user.rules';

describe('canChangeRole', () => {
  it('allows an admin to change another active user', () => {
    expect(canChangeRole(buildUser({ role: 'admin' }), buildUser())).toBe(true);
  });

  it('forbids non-admins', () => {
    expect(canChangeRole(buildUser({ role: 'member' }), buildUser())).toBe(false);
  });

  it('forbids admins from changing their own role', () => {
    const admin = buildUser({ role: 'admin' });
    expect(canChangeRole(admin, admin)).toBe(false);
  });

  it('forbids changing a suspended user', () => {
    expect(canChangeRole(buildUser({ role: 'admin' }), buildUser({ status: 'suspended' }))).toBe(false);
  });
});

describe('assertCanChangeRole', () => {
  it('rejects assigning the role the user already has', () => {
    const target = buildUser({ role: 'viewer' });
    expect(() => {
      assertCanChangeRole(buildUser({ role: 'admin' }), target, 'viewer');
    }).toThrow(expect.objectContaining({ code: 'CONFLICT' }));
  });
});

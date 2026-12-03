import { AppError } from '@/shared/domain/errors';
import type { User, UserRole } from '@/features/users/domain/entities/user.entity';

export const isAdmin = (user: User): boolean => user.role === 'admin';

/** Admins can change other non-suspended users' roles, never their own. */
export const canChangeRole = (actor: User, target: User): boolean =>
  isAdmin(actor) && actor.id !== target.id && target.status !== 'suspended';

export function assertCanChangeRole(actor: User, target: User, role: UserRole): void {
  if (!canChangeRole(actor, target)) {
    throw new AppError('FORBIDDEN', "You don't have permission to change this user's role.");
  }
  if (target.role === role) {
    throw new AppError('CONFLICT', `${target.name} already has the ${role} role.`);
  }
}

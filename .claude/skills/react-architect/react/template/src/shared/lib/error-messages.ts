import type { AppError, AppErrorCode } from '@/shared/domain/errors';

const FALLBACK: Record<AppErrorCode, string> = {
  NETWORK: "Can't reach the server. Check your connection and try again.",
  TIMEOUT: 'The server took too long to respond. Try again.',
  ABORTED: 'The request was cancelled.',
  UNAUTHORIZED: 'Your session has expired. Sign in again.',
  FORBIDDEN: "You don't have permission to do that.",
  NOT_FOUND: "We couldn't find what you were looking for.",
  CONFLICT: 'This was changed by someone else. Refresh and try again.',
  VALIDATION: 'Some of the information is invalid.',
  RATE_LIMITED: 'Too many requests. Wait a moment and try again.',
  SERVER: 'Something went wrong on our side. Try again shortly.',
  CONTRACT: 'Something went wrong on our side. Try again shortly.',
  UNKNOWN: 'Something went wrong. Try again.',
};

// Codes whose messages are written for end users (domain rules, field validation).
const USER_FACING: ReadonlySet<AppErrorCode> = new Set(['VALIDATION', 'CONFLICT', 'FORBIDDEN']);

export const toUserMessage = (error: AppError): string =>
  USER_FACING.has(error.code) && error.message ? error.message : FALLBACK[error.code];

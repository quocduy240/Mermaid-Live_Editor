// src/interfaces/http/errorMapper.ts
import { DomainError } from '../../domain/errors';
import type { ApiErrorBody } from '../../shared/cloudContracts';
import type { Logger } from '../../use-cases/ports';

const STATUS_BY_CODE: Record<string, number> = {
  VALIDATION_ERROR: 400,
  INVALID_SLUG: 400,
  INVALID_SVG: 400,
  INVALID_IMAGE: 400,
  INVALID_AI_REQUEST: 400,
  UNAUTHORIZED: 401,
  DIAGRAM_NOT_FOUND: 404,
  IMAGE_NOT_FOUND: 404,
  UNSAFE_DIAGRAM_CODE: 422,
  INVALID_DIAGRAM_CODE: 422,
  AI_GENERATION_FAILED: 422,
  RATE_LIMITED: 429,
  AI_UNAVAILABLE: 503
};

export type ErrorStatus = 400 | 401 | 404 | 422 | 429 | 500 | 503;

/**
 * Maps errors to a safe HTTP response. Unknown errors (D1, KV, R2, SDKs...)
 * are logged server-side and never leak their message to the client.
 */
export function toHttpError(error: unknown, logger: Logger): { status: ErrorStatus; body: ApiErrorBody } {
  if (error instanceof DomainError) {
    const status = (STATUS_BY_CODE[error.code] ?? 400) as ErrorStatus;
    return { status, body: { error: { code: error.code, message: error.message } } };
  }
  logger.error('Unhandled error', error);
  return { status: 500, body: { error: { code: 'INTERNAL', message: 'Internal error' } } };
}

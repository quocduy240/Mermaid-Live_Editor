// src/domain/errors.ts
/**
 * Base class for every business error. Interfaces map `code` to a transport
 * status; the original message never carries infrastructure details.
 */
export abstract class DomainError extends Error {
  abstract readonly code: string;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends DomainError {
  readonly code = 'VALIDATION_ERROR';
}

export class InvalidSlugError extends DomainError {
  readonly code = 'INVALID_SLUG';
  constructor() {
    super('Invalid diagram slug');
  }
}

export class DiagramNotFoundError extends DomainError {
  readonly code = 'DIAGRAM_NOT_FOUND';
  constructor() {
    super('Diagram not found');
  }
}

export class InvalidSvgError extends DomainError {
  readonly code = 'INVALID_SVG';
}

export class InvalidImageError extends DomainError {
  readonly code = 'INVALID_IMAGE';
}

export class DiagramImageNotFoundError extends DomainError {
  readonly code = 'IMAGE_NOT_FOUND';
  constructor() {
    super('Diagram image not found');
  }
}

export class UnauthorizedError extends DomainError {
  readonly code = 'UNAUTHORIZED';
  constructor() {
    super('Admin token required');
  }
}

export class RateLimitedError extends DomainError {
  readonly code = 'RATE_LIMITED';
  constructor() {
    super('Too many requests, please try again later');
  }
}

export class AiUnavailableError extends DomainError {
  readonly code = 'AI_UNAVAILABLE';
  constructor() {
    super('AI is temporarily unavailable');
  }
}

export class InvalidDiagramRequestError extends DomainError {
  readonly code = 'INVALID_AI_REQUEST';
}

export class UnsafeDiagramCodeError extends DomainError {
  readonly code = 'UNSAFE_DIAGRAM_CODE';
}

export class InvalidDiagramCodeError extends DomainError {
  readonly code = 'INVALID_DIAGRAM_CODE';
}

export class DiagramGenerationFailedError extends DomainError {
  readonly code = 'AI_GENERATION_FAILED';
  readonly lastCode: string;
  readonly lastError: string;
  readonly attempts: number;

  constructor(lastCode: string, lastError: string, attempts: number) {
    super(`AI could not produce a valid diagram after ${attempts} attempts`);
    this.lastCode = lastCode;
    this.lastError = lastError;
    this.attempts = attempts;
  }
}

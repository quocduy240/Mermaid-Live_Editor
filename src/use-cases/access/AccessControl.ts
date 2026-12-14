// src/use-cases/access/AccessControl.ts
import { RateLimitedError, UnauthorizedError } from '../../domain/errors';
import type { AuthVerifier, RateLimiter } from '../ports';

export class AuthorizeAdmin {
  constructor(private readonly verifier: AuthVerifier) {}

  async execute(token: string | null): Promise<void> {
    const ok = await this.verifier.verify(token);
    if (!ok) {
      throw new UnauthorizedError();
    }
  }
}

export interface RateLimitRule {
  bucket: string;
  limit: number;
  windowSeconds: number;
}

export class EnforceRateLimit {
  constructor(private readonly limiter: RateLimiter) {}

  /** Checks every rule; the first exhausted bucket rejects the request. */
  async execute(rules: RateLimitRule[]): Promise<void> {
    for (const rule of rules) {
      const allowed = await this.limiter.consume(rule.bucket, rule.limit, rule.windowSeconds);
      if (!allowed) {
        throw new RateLimitedError();
      }
    }
  }
}

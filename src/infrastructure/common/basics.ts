// src/infrastructure/common/basics.ts
import type { AuthVerifier, Clock, IdGenerator, Logger } from '../../use-cases/ports';

export class SystemClock implements Clock {
  now(): number {
    return Date.now();
  }
}

export class RandomIdGenerator implements IdGenerator {
  uuid(): string {
    return crypto.randomUUID();
  }

  slugSuffix(): string {
    const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  }
}

/** Compares a bearer token against the configured admin token in constant time. */
export class TokenAuthVerifier implements AuthVerifier {
  private readonly expected: Uint8Array;

  constructor(adminToken: string | undefined) {
    this.expected = new TextEncoder().encode(adminToken ?? '');
  }

  async verify(token: string | null): Promise<boolean> {
    if (this.expected.length === 0 || !token) {
      return false;
    }
    const given = new TextEncoder().encode(token);
    let diff = given.length ^ this.expected.length;
    for (let i = 0; i < this.expected.length; i += 1) {
      diff |= this.expected[i] ^ (given[i] ?? 0);
    }
    return diff === 0;
  }
}

export class ConsoleLogger implements Logger {
  error(message: string, detail?: unknown): void {
    console.error(`[mermaid-live-editor] ${message}`, detail);
  }
}

export function positiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

// src/use-cases/ports.ts
import type { Diagram } from '../domain/Diagram';
import type { DiagramRequest } from '../domain/DiagramRequest';

export interface DiagramRepository {
  list(limit: number): Promise<Diagram[]>;
  findBySlug(slug: string): Promise<Diagram | null>;
  insert(diagram: Diagram): Promise<void>;
  update(diagram: Diagram): Promise<void>;
  delete(slug: string): Promise<void>;
}

export interface StoredBlob {
  body: ReadableStream | Uint8Array | string;
  contentType: string;
}

export interface BlobStore {
  put(key: string, body: string | Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<StoredBlob | null>;
  delete(key: string): Promise<void>;
}

export interface DiagramCache {
  get(slug: string): Promise<Diagram | null>;
  set(diagram: Diagram): Promise<void>;
  invalidate(slug: string): Promise<void>;
}

export interface RateLimiter {
  /** Returns false when the bucket has exceeded `limit` within the window. */
  consume(bucket: string, limit: number, windowSeconds: number): Promise<boolean>;
}

export interface AuthVerifier {
  verify(token: string | null): Promise<boolean>;
}

export interface Clock {
  now(): number;
}

export interface IdGenerator {
  uuid(): string;
  slugSuffix(): string;
}

/** Text-to-diagram generator (Gemini on the server, HTTP client in the browser). */
export interface DiagramAi {
  generate(request: DiagramRequest): Promise<string>;
  repair(request: DiagramRequest | null, code: string, error: string): Promise<string>;
}

export type ValidationResult =
  | { ok: true; diagramType: string }
  | { ok: false; error: string };

export interface DiagramValidator {
  validate(code: string): Promise<ValidationResult>;
}

export interface ProgressEvent {
  attempt: number;
  max: number;
  phase: 'generating' | 'validating' | 'repairing' | 'done';
}

export interface ProgressReporter {
  report(event: ProgressEvent): void;
}

export interface Logger {
  error(message: string, detail?: unknown): void;
}

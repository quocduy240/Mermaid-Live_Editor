// src/use-cases/__fixtures__/fakes.ts
import { jest } from '@jest/globals';
import type { Diagram } from '../../domain/Diagram';
import type {
  BlobStore,
  Clock,
  DiagramCache,
  DiagramRepository,
  IdGenerator,
  Logger,
  RateLimiter,
  StoredBlob
} from '../ports';

export const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
export const PNG_BASE64 = Buffer.from(PNG_BYTES).toString('base64');

export function makeDiagram(overrides: Partial<Diagram> = {}): Diagram {
  return {
    id: 'id-1',
    slug: 'checkout-flow-abc123',
    title: 'Checkout flow',
    code: 'flowchart TD\nA-->B',
    config: '{}',
    rough: false,
    diagramType: 'flowchart',
    projectKey: 'general',
    tags: [],
    svgKey: 'snapshots/checkout-flow-abc123.svg',
    version: 1,
    createdAt: 1_000,
    updatedAt: 1_000,
    ...overrides
  };
}

export function fakeRepo(initial: Diagram[] = []) {
  const items = new Map(initial.map((d) => [d.slug, d]));
  return {
    items,
    list: jest.fn(async (limit: number, projectKey?: string) =>
      [...items.values()]
        .filter((d) => d.deletedAt === undefined && (!projectKey || d.projectKey === projectKey))
        .slice(0, limit)
    ),
    findBySlug: jest.fn(async (slug: string) => items.get(slug) ?? null),
    insert: jest.fn(async (d: Diagram) => {
      items.set(d.slug, d);
    }),
    update: jest.fn(async (d: Diagram) => {
      items.set(d.slug, d);
    }),
    softDelete: jest.fn(async (slug: string, deletedAt: number) => {
      const existing = items.get(slug);
      if (!existing) return false;
      items.set(slug, { ...existing, deletedAt: existing.deletedAt ?? deletedAt });
      return true;
    }),
    restore: jest.fn(async (slug: string, updatedAt: number) => {
      const existing = items.get(slug);
      if (!existing) return null;
      const { deletedAt: _deleted, ...rest } = existing;
      const next: Diagram = { ...rest, updatedAt };
      items.set(slug, next);
      return next;
    }),
    delete: jest.fn(async (slug: string) => {
      items.delete(slug);
    }),
    checkSchema: jest.fn(async () => true)
  } satisfies DiagramRepository & { items: Map<string, Diagram> };
}

export function fakeCache(initial: Diagram[] = []) {
  const items = new Map(initial.map((d) => [d.slug, d]));
  return {
    items,
    get: jest.fn(async (slug: string) => items.get(slug) ?? null),
    set: jest.fn(async (d: Diagram) => {
      items.set(d.slug, d);
    }),
    invalidate: jest.fn(async (slug: string) => {
      items.delete(slug);
    })
  } satisfies DiagramCache & { items: Map<string, Diagram> };
}

export function fakeBlobs(initial: Record<string, StoredBlob> = {}) {
  const items = new Map(Object.entries(initial));
  return {
    items,
    put: jest.fn(async (key: string, body: string | Uint8Array, contentType: string) => {
      items.set(key, { body, contentType });
    }),
    get: jest.fn(async (key: string) => items.get(key) ?? null),
    delete: jest.fn(async (key: string) => {
      items.delete(key);
    })
  } satisfies BlobStore & { items: Map<string, StoredBlob> };
}

export const fixedClock = (now = 5_000): Clock => ({ now: () => now });

export const fixedIds: IdGenerator = { uuid: () => 'uuid-1', slugSuffix: () => 'abc123' };

export const allowAll: RateLimiter = { consume: async () => true };

export const silentLogger = (): Logger & { error: ReturnType<typeof jest.fn> } => ({ error: jest.fn() });

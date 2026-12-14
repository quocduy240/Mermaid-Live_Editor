// src/infrastructure/cloudflare/kvAndR2.ts
import type { Diagram } from '../../domain/Diagram';
import type { BlobStore, DiagramCache, RateLimiter, StoredBlob } from '../../use-cases/ports';

/** Cache key is versioned so entries written by the pre-week-1 worker are ignored. */
const cacheKey = (slug: string): string => `diagram:v2:${slug}`;

export class KvDiagramCache implements DiagramCache {
  constructor(private readonly kv: KVNamespace) {}

  async get(slug: string): Promise<Diagram | null> {
    const raw = await this.kv.get(cacheKey(slug));
    return raw ? (JSON.parse(raw) as Diagram) : null;
  }

  async set(diagram: Diagram): Promise<void> {
    await this.kv.put(cacheKey(diagram.slug), JSON.stringify(diagram), { expirationTtl: 86_400 });
  }

  async invalidate(slug: string): Promise<void> {
    await this.kv.delete(cacheKey(slug));
  }
}

export class R2BlobStore implements BlobStore {
  constructor(private readonly bucket: R2Bucket) {}

  async put(key: string, body: string | Uint8Array, contentType: string): Promise<void> {
    await this.bucket.put(key, body, { httpMetadata: { contentType } });
  }

  async get(key: string): Promise<StoredBlob | null> {
    const object = await this.bucket.get(key);
    if (!object) return null;
    return {
      body: object.body as unknown as ReadableStream,
      contentType: object.httpMetadata?.contentType ?? 'application/octet-stream'
    };
  }

  async delete(key: string): Promise<void> {
    await this.bucket.delete(key);
  }
}

/**
 * Fixed-window counter in KV. KV is eventually consistent, so limits are
 * approximate — good enough to stop abuse of the admin API and AI quota.
 */
export class KvRateLimiter implements RateLimiter {
  constructor(private readonly kv: KVNamespace) {}

  async consume(bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
    const window = Math.floor(Date.now() / 1000 / windowSeconds);
    const key = `rl:${bucket}:${window}`;
    const current = Number.parseInt((await this.kv.get(key)) ?? '0', 10) || 0;
    if (current >= limit) {
      return false;
    }
    await this.kv.put(key, String(current + 1), { expirationTtl: Math.max(60, windowSeconds) });
    return true;
  }
}

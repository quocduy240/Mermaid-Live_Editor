// src/infrastructure/node/localStores.ts
import fs from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_PROJECT_KEY, type Diagram } from '../../domain/Diagram';
import type { BlobStore, DiagramCache, DiagramRepository, RateLimiter, StoredBlob } from '../../use-cases/ports';

type LegacyRecord = Partial<Diagram> & { r2SvgKey?: string; r2PngKey?: string; r2OgKey?: string };

function normalize(raw: LegacyRecord): Diagram {
  const { r2SvgKey, r2PngKey, r2OgKey, ...rest } = raw;
  const svgKey = rest.svgKey ?? r2SvgKey;
  const pngKey = rest.pngKey ?? r2PngKey;
  const ogKey = rest.ogKey ?? r2OgKey;
  return {
    ...(rest as Diagram),
    projectKey: rest.projectKey || DEFAULT_PROJECT_KEY,
    tags: Array.isArray(rest.tags) ? rest.tags : [],
    ...(svgKey ? { svgKey } : {}),
    ...(pngKey ? { pngKey } : {}),
    ...(ogKey ? { ogKey } : {}),
    version: rest.version ?? 1
  };
}

/** JSON-file repository for `npm run dev` / AI Studio preview (data in .data/). */
export class FileDiagramRepository implements DiagramRepository {
  constructor(private readonly file: string) {}

  private async readAll(): Promise<Diagram[]> {
    try {
      const parsed: unknown = JSON.parse(await fs.readFile(this.file, 'utf8'));
      return Array.isArray(parsed) ? (parsed as LegacyRecord[]).map(normalize) : [];
    } catch {
      return [];
    }
  }

  private async writeAll(items: Diagram[]): Promise<void> {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    await fs.writeFile(this.file, JSON.stringify(items, null, 2), 'utf8');
  }

  async list(limit: number, projectKey?: string): Promise<Diagram[]> {
    const all = await this.readAll();
    return all
      .filter((d) => d.deletedAt === undefined && (!projectKey || d.projectKey === projectKey))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, limit);
  }

  async findBySlug(slug: string): Promise<Diagram | null> {
    const all = await this.readAll();
    return all.find((d) => d.slug === slug) ?? null;
  }

  async insert(diagram: Diagram): Promise<void> {
    const all = await this.readAll();
    await this.writeAll([diagram, ...all]);
  }

  async update(diagram: Diagram): Promise<void> {
    const all = await this.readAll();
    await this.writeAll(all.map((d) => (d.slug === diagram.slug ? diagram : d)));
  }

  async softDelete(slug: string, deletedAt: number): Promise<boolean> {
    const all = await this.readAll();
    let changed = false;
    const next = all.map((d) => {
      if (d.slug !== slug) return d;
      changed = true;
      return { ...d, deletedAt: d.deletedAt ?? deletedAt };
    });
    if (changed) {
      await this.writeAll(next);
    }
    return changed;
  }

  async restore(slug: string, updatedAt: number): Promise<Diagram | null> {
    const all = await this.readAll();
    let restored: Diagram | null = null;
    const next = all.map((d) => {
      if (d.slug !== slug) return d;
      const { deletedAt: _deleted, ...rest } = d;
      restored = { ...rest, updatedAt };
      return restored;
    });
    if (!restored) return null;
    await this.writeAll(next);
    return restored;
  }

  async delete(slug: string): Promise<void> {
    const all = await this.readAll();
    await this.writeAll(all.filter((d) => d.slug !== slug));
  }

  async checkSchema(): Promise<boolean> {
    return true;
  }
}

/** Filesystem stand-in for R2. Keys are validated so they cannot escape the root. */
export class FsBlobStore implements BlobStore {
  constructor(private readonly root: string) {}

  private resolve(key: string): string | null {
    const resolved = path.resolve(this.root, key);
    return resolved.startsWith(this.root + path.sep) ? resolved : null;
  }

  async put(key: string, body: string | Uint8Array, contentType: string): Promise<void> {
    const target = this.resolve(key);
    if (!target) return;
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, body);
    await fs.writeFile(`${target}.meta`, contentType, 'utf8');
  }

  async get(key: string): Promise<StoredBlob | null> {
    const candidates = [this.resolve(key)];
    // Pre-week-1 dev server stored SVGs as .data/r2/<slug>.svg
    if (key.startsWith('snapshots/')) {
      candidates.push(this.resolve(path.basename(key)));
    }
    for (const target of candidates) {
      if (!target) continue;
      try {
        const body = new Uint8Array(await fs.readFile(target));
        let contentType = key.endsWith('.png') ? 'image/png' : 'image/svg+xml; charset=utf-8';
        try {
          contentType = await fs.readFile(`${target}.meta`, 'utf8');
        } catch {
          // metadata is optional
        }
        return { body, contentType };
      } catch {
        // try next candidate
      }
    }
    return null;
  }

  async delete(key: string): Promise<void> {
    const target = this.resolve(key);
    if (!target) return;
    await fs.rm(target, { force: true });
    await fs.rm(`${target}.meta`, { force: true });
  }
}

export class MemoryDiagramCache implements DiagramCache {
  private readonly store = new Map<string, Diagram>();

  async get(slug: string): Promise<Diagram | null> {
    return this.store.get(slug) ?? null;
  }

  async set(diagram: Diagram): Promise<void> {
    this.store.set(diagram.slug, diagram);
  }

  async invalidate(slug: string): Promise<void> {
    this.store.delete(slug);
  }
}

export class MemoryRateLimiter implements RateLimiter {
  private readonly counters = new Map<string, number>();

  async consume(bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
    const key = `${bucket}:${Math.floor(Date.now() / 1000 / windowSeconds)}`;
    const current = this.counters.get(key) ?? 0;
    if (current >= limit) return false;
    this.counters.set(key, current + 1);
    if (this.counters.size > 10_000) this.counters.clear();
    return true;
  }
}

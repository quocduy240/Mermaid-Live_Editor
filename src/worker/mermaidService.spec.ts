// src/worker/mermaidService.spec.ts
import { describe, expect, it, jest } from '@jest/globals';
import type { WorkerEnv } from '../composition/worker';
import { PNG_BYTES } from '../use-cases/__fixtures__/fakes';
import { MermaidService } from './index';

interface FakeRow {
  id: string;
  slug: string;
  title: string;
  code: string;
  config: string;
  rough: number;
  diagram_type: string | null;
  r2_svg_key: string | null;
  r2_png_key: string | null;
  r2_og_key: string | null;
  project_key: string;
  tags: string;
  deleted_at: number | null;
  version: number;
  created_at: number;
  updated_at: number;
}

function makeFakeWorkerEnv(): WorkerEnv {
  const rows: FakeRow[] = [
    {
      id: 'id-bo3',
      slug: 'thap-dinh-duong-abc123',
      title: 'Tháp dinh dưỡng',
      code: 'flowchart TD\nA-->B',
      config: '{}',
      rough: 0,
      diagram_type: 'flowchart',
      r2_svg_key: 'snapshots/thap-dinh-duong-abc123.svg',
      r2_png_key: 'png/thap-dinh-duong-abc123.png',
      r2_og_key: null,
      project_key: 'bo3dinhduong',
      tags: '["dinh-duong"]',
      deleted_at: null,
      version: 3,
      created_at: 1000,
      updated_at: 2000
    },
    {
      id: 'id-bo3-deleted',
      slug: 'deleted-bo3-999999',
      title: 'Đã xóa mềm',
      code: 'flowchart TD\nX-->Y',
      config: '{}',
      rough: 0,
      diagram_type: 'flowchart',
      r2_svg_key: null,
      r2_png_key: 'png/deleted-bo3-999999.png',
      r2_og_key: null,
      project_key: 'bo3dinhduong',
      tags: '[]',
      deleted_at: 1500,
      version: 1,
      created_at: 1000,
      updated_at: 1500
    },
    {
      id: 'id-other',
      slug: 'other-project-333333',
      title: 'General flow',
      code: 'flowchart TD\nC-->D',
      config: '{}',
      rough: 1,
      diagram_type: 'flowchart',
      r2_svg_key: 'snapshots/other-project-333333.svg',
      r2_png_key: null,
      r2_og_key: null,
      project_key: 'general',
      tags: '[]',
      deleted_at: null,
      version: 1,
      created_at: 1000,
      updated_at: 1800
    }
  ];

  const kvStore = new Map<string, string>();
  const r2Store = new Map<string, { bytes: Uint8Array; contentType: string }>([
    ['png/thap-dinh-duong-abc123.png', { bytes: PNG_BYTES, contentType: 'image/png' }],
    ['snapshots/thap-dinh-duong-abc123.svg', { bytes: new TextEncoder().encode('<svg/>'), contentType: 'image/svg+xml' }],
    ['png/deleted-bo3-999999.png', { bytes: PNG_BYTES, contentType: 'image/png' }]
  ]);

  const db = {
    prepare: (sql: string) => {
      let bound: unknown[] = [];
      const stmt = {
        bind: (...args: unknown[]) => {
          bound = args;
          return stmt;
        },
        all: async <T>() => {
          if (sql.includes('AND project_key = ?')) {
            const [projectKey, limit] = bound as [string, number];
            return {
              results: rows.filter((r) => r.deleted_at === null && r.project_key === projectKey).slice(0, limit) as T[]
            };
          }
          if (sql.includes('WHERE deleted_at IS NULL')) {
            const [limit] = bound as [number];
            return { results: rows.filter((r) => r.deleted_at === null).slice(0, limit) as T[] };
          }
          return { results: [] as T[] };
        },
        first: async <T>() => {
          const [slug] = bound as [string];
          return (rows.find((r) => r.slug === slug) ?? null) as T | null;
        },
        run: async () => ({ meta: { changes: 0 } })
      };
      return stmt;
    }
  } as unknown as D1Database;

  const kv = {
    get: jest.fn(async (key: string) => kvStore.get(key) ?? null),
    put: jest.fn(async (key: string, value: string) => {
      kvStore.set(key, value);
    }),
    delete: jest.fn(async (key: string) => {
      kvStore.delete(key);
    })
  } as unknown as KVNamespace;

  const r2 = {
    get: jest.fn(async (key: string) => {
      const hit = r2Store.get(key);
      if (!hit) return null;
      return {
        body: hit.bytes,
        httpMetadata: { contentType: hit.contentType }
      };
    }),
    put: jest.fn(async () => undefined),
    delete: jest.fn(async () => undefined)
  } as unknown as R2Bucket;

  return {
    DB: db,
    KV: kv,
    R2: r2,
    ASSETS: { fetch: jest.fn() } as unknown as Fetcher,
    ADMIN_TOKEN: 'test-admin-token-01234567890123456789'
  };
}

describe('MermaidService (Workers RPC entrypoint)', () => {
  it('lists active diagrams filtered by projectKey', async () => {
    const svc = new MermaidService({} as ExecutionContext, makeFakeWorkerEnv());
    const bo3 = await svc.listDiagrams('bo3dinhduong');

    expect(bo3).toEqual([
      {
        slug: 'thap-dinh-duong-abc123',
        title: 'Tháp dinh dưỡng',
        projectKey: 'bo3dinhduong',
        diagramType: 'flowchart',
        rough: false,
        version: 3,
        hasPng: true,
        hasSvg: true,
        updatedAt: 2000
      }
    ]);
  });

  it('returns image ArrayBuffer via getDiagramImage and { found: false } for missing or invalid slugs', async () => {
    const svc = new MermaidService({} as ExecutionContext, makeFakeWorkerEnv());

    const png = await svc.getDiagramImage('thap-dinh-duong-abc123', 'png');
    expect(png.found).toBe(true);
    expect(png.contentType).toBe('image/png');
    expect(png.etag).toBe('"thap-dinh-duong-abc123-v3-png"');
    expect(new Uint8Array(png.bytes!)[0]).toBe(0x89);

    const svg = await svc.getDiagramImage('thap-dinh-duong-abc123', 'svg');
    expect(svg.found).toBe(true);
    expect(svg.contentType).toBe('image/svg+xml; charset=utf-8');

    // Soft-deleted diagrams keep serving R2 images for existing embeds
    const softDeletedImg = await svc.getDiagramImage('deleted-bo3-999999', 'png');
    expect(softDeletedImg.found).toBe(true);

    await expect(svc.getDiagramImage('does-not-exist-123', 'png')).resolves.toEqual({ found: false });
    await expect(svc.getDiagramImage('../bad-slug', 'svg')).resolves.toEqual({ found: false });
  });

  it('exposes generateDiagram and repairDiagram RPC methods', async () => {
    const svc = new MermaidService({} as ExecutionContext, makeFakeWorkerEnv());
    await expect(svc.generateDiagram({ sourceText: '' })).rejects.toThrow();
    await expect(svc.repairDiagram('flowchart TD\nA-->B', '')).rejects.toThrow();
  });
});

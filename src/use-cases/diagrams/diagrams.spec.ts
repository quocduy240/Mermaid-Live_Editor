// src/use-cases/diagrams/diagrams.spec.ts
import { describe, expect, it } from '@jest/globals';
import {
  DiagramImageNotFoundError,
  DiagramNotFoundError,
  InvalidImageError,
  InvalidSlugError,
  InvalidSvgError
} from '../../domain/errors';
import {
  fakeBlobs,
  fakeCache,
  fakeRepo,
  fixedClock,
  fixedIds,
  makeDiagram,
  PNG_BASE64
} from '../__fixtures__/fakes';
import { DeleteDiagram } from './DeleteDiagram';
import { GetDiagram } from './GetDiagram';
import { GetDiagramImage } from './GetDiagramImage';
import { ListDiagrams } from './ListDiagrams';
import { ResolveShortLink } from './ResolveShortLink';
import { RestoreDiagram } from './RestoreDiagram';
import { SaveDiagram } from './SaveDiagram';
import { UpdateDiagram } from './UpdateDiagram';

const draft = {
  title: 'Quy trình nấu gạo lứt',
  code: 'flowchart TD\nA-->B',
  config: '{}',
  rough: false,
  diagramType: 'flowchart'
};

describe('SaveDiagram', () => {
  it('creates a slug, stores snapshots, persists and caches the diagram', async () => {
    const repo = fakeRepo();
    const cache = fakeCache();
    const blobs = fakeBlobs();
    const useCase = new SaveDiagram(repo, cache, blobs, fixedClock(42), fixedIds);

    const saved = await useCase.execute({
      ...draft,
      projectKey: 'bo3dinhduong',
      tags: ['dinh-duong', 'giam-can'],
      svgSnapshot: '<svg onload="x()"><rect/></svg>',
      pngSnapshot: PNG_BASE64,
      ogSnapshot: PNG_BASE64
    });

    expect(saved.slug).toBe('quy-trinh-nau-gao-lut-abc123');
    expect(saved.projectKey).toBe('bo3dinhduong');
    expect(saved.tags).toEqual(['dinh-duong', 'giam-can']);
    expect(saved.version).toBe(1);
    expect(saved.createdAt).toBe(42);
    expect(saved.svgKey).toBe('snapshots/quy-trinh-nau-gao-lut-abc123.svg');
    expect(saved.pngKey).toBe('png/quy-trinh-nau-gao-lut-abc123.png');
    expect(saved.ogKey).toBe('og/quy-trinh-nau-gao-lut-abc123.png');
    expect(blobs.items.get(saved.svgKey!)?.body).toBe('<svg><rect/></svg>');
    expect(blobs.items.get(saved.pngKey!)?.contentType).toBe('image/png');
    expect(repo.insert).toHaveBeenCalledWith(saved);
    expect(cache.set).toHaveBeenCalledWith(saved);
  });

  it('writes nothing when a snapshot is invalid', async () => {
    const repo = fakeRepo();
    const blobs = fakeBlobs();
    const useCase = new SaveDiagram(repo, fakeCache(), blobs, fixedClock(), fixedIds);

    await expect(
      useCase.execute({ ...draft, svgSnapshot: '<svg/>', pngSnapshot: Buffer.from('nope').toString('base64') })
    ).rejects.toBeInstanceOf(InvalidImageError);
    await expect(useCase.execute({ ...draft, svgSnapshot: '<html/>' })).rejects.toBeInstanceOf(InvalidSvgError);
    expect(blobs.put).not.toHaveBeenCalled();
    expect(repo.insert).not.toHaveBeenCalled();
  });
});

describe('UpdateDiagram', () => {
  it('keeps the slug, bumps the version and refreshes the cache', async () => {
    const existing = makeDiagram({ version: 3 });
    const repo = fakeRepo([existing]);
    const cache = fakeCache([existing]);
    const blobs = fakeBlobs();
    const useCase = new UpdateDiagram(repo, cache, blobs, fixedClock(9_000));

    const updated = await useCase.execute(existing.slug, { ...draft, pngSnapshot: PNG_BASE64 });

    expect(updated.slug).toBe(existing.slug);
    expect(updated.id).toBe(existing.id);
    expect(updated.version).toBe(4);
    expect(updated.updatedAt).toBe(9_000);
    expect(updated.createdAt).toBe(existing.createdAt);
    expect(updated.svgKey).toBe(existing.svgKey);
    expect(updated.pngKey).toBe(`png/${existing.slug}.png`);
    expect(cache.invalidate).toHaveBeenCalledWith(existing.slug);
    expect(cache.items.get(existing.slug)).toEqual(updated);
    expect(repo.update).toHaveBeenCalledWith(updated);
  });

  it('fails for unknown or malformed slugs', async () => {
    const useCase = new UpdateDiagram(fakeRepo(), fakeCache(), fakeBlobs(), fixedClock());
    await expect(useCase.execute('missing-slug', draft)).rejects.toBeInstanceOf(DiagramNotFoundError);
    await expect(useCase.execute('../x', draft)).rejects.toBeInstanceOf(InvalidSlugError);
  });
});

describe('GetDiagram', () => {
  it('returns cached diagrams without touching the repository', async () => {
    const d = makeDiagram();
    const repo = fakeRepo();
    const useCase = new GetDiagram(repo, fakeCache([d]));
    await expect(useCase.execute(d.slug)).resolves.toEqual(d);
    expect(repo.findBySlug).not.toHaveBeenCalled();
  });

  it('falls back to the repository and fills the cache', async () => {
    const d = makeDiagram();
    const cache = fakeCache();
    const useCase = new GetDiagram(fakeRepo([d]), cache);
    await expect(useCase.execute(d.slug)).resolves.toEqual(d);
    expect(cache.set).toHaveBeenCalledWith(d);
  });

  it('throws DiagramNotFoundError when missing', async () => {
    const useCase = new GetDiagram(fakeRepo(), fakeCache());
    await expect(useCase.execute('missing-slug')).rejects.toBeInstanceOf(DiagramNotFoundError);
  });
});

describe('DeleteDiagram & RestoreDiagram', () => {
  it('soft-deletes by default: hides from list and invalidates cache without removing R2 blobs', async () => {
    const d = makeDiagram({ pngKey: 'png/checkout-flow-abc123.png', projectKey: 'bo3dinhduong' });
    const repo = fakeRepo([d]);
    const cache = fakeCache([d]);
    const blobs = fakeBlobs({
      [d.svgKey!]: { body: '<svg/>', contentType: 'image/svg+xml' },
      [d.pngKey!]: { body: new Uint8Array([1]), contentType: 'image/png' }
    });

    await new DeleteDiagram(repo, cache, blobs, fixedClock(7_000)).execute(d.slug);

    expect(repo.items.get(d.slug)?.deletedAt).toBe(7_000);
    expect(cache.invalidate).toHaveBeenCalledWith(d.slug);
    expect(blobs.delete).not.toHaveBeenCalled();
    expect(await new ListDiagrams(repo).execute()).toEqual([]);

    const restored = await new RestoreDiagram(repo, cache, fixedClock(8_000)).execute(d.slug);
    expect(restored.deletedAt).toBeUndefined();
    expect(restored.updatedAt).toBe(8_000);
    expect(await new ListDiagrams(repo).execute('bo3dinhduong')).toHaveLength(1);
  });

  it('hard-deletes DB record, cache and R2 blobs when hard=true', async () => {
    const d = makeDiagram({ pngKey: 'png/checkout-flow-abc123.png' });
    const repo = fakeRepo([d]);
    const cache = fakeCache([d]);
    const blobs = fakeBlobs();
    await new DeleteDiagram(repo, cache, blobs).execute(d.slug, { hard: true });

    expect(repo.items.has(d.slug)).toBe(false);
    expect(cache.invalidate).toHaveBeenCalledWith(d.slug);
    expect(blobs.delete).toHaveBeenCalledWith(d.svgKey ?? '');
    expect(blobs.delete).toHaveBeenCalledWith(d.pngKey ?? '');
    expect(blobs.delete).toHaveBeenCalledWith('og/checkout-flow-abc123.png');
  });
});

describe('ListDiagrams', () => {
  it('clamps the limit and filters by projectKey when supplied', async () => {
    const d1 = makeDiagram({ slug: 'a-111111', projectKey: 'bo3dinhduong' });
    const d2 = makeDiagram({ slug: 'b-222222', projectKey: 'general' });
    const repo = fakeRepo([d1, d2]);

    await new ListDiagrams(repo).execute(10_000);
    expect(repo.list).toHaveBeenCalledWith(200);

    const filtered = await new ListDiagrams(repo).execute('bo3dinhduong');
    expect(filtered.map((item) => item.slug)).toEqual(['a-111111']);
  });
});

describe('ResolveShortLink', () => {
  it('returns null for unknown or malformed slugs', async () => {
    const useCase = new ResolveShortLink(new GetDiagram(fakeRepo(), fakeCache()));
    await expect(useCase.execute('missing-slug')).resolves.toBeNull();
    await expect(useCase.execute('BAD')).resolves.toBeNull();
  });
});

describe('GetDiagramImage', () => {
  it('returns the PNG with a version-based ETag', async () => {
    const d = makeDiagram({ version: 7, pngKey: 'png/checkout-flow-abc123.png' });
    const blobs = fakeBlobs({ 'png/checkout-flow-abc123.png': { body: new Uint8Array([1]), contentType: 'image/png' } });
    const useCase = new GetDiagramImage(new GetDiagram(fakeRepo([d]), fakeCache()), blobs);

    const image = await useCase.execute({ slug: d.slug, format: 'png' });
    expect(image.etag).toBe('"checkout-flow-abc123-v7-png"');
    expect(image.blob.contentType).toBe('image/png');
  });

  it('throws DiagramImageNotFoundError when the diagram or blob is missing', async () => {
    const d = makeDiagram();
    const useCase = new GetDiagramImage(new GetDiagram(fakeRepo([d]), fakeCache()), fakeBlobs());
    await expect(useCase.execute({ slug: d.slug, format: 'png' })).rejects.toBeInstanceOf(DiagramImageNotFoundError);
    await expect(useCase.execute({ slug: d.slug, format: 'svg' })).rejects.toBeInstanceOf(DiagramImageNotFoundError);
    await expect(useCase.execute({ slug: 'missing-slug', format: 'svg' })).rejects.toBeInstanceOf(
      DiagramImageNotFoundError
    );
  });
});

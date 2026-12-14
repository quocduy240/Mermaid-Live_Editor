// src/use-cases/diagrams/UpdateDiagram.ts
import type { Diagram, DiagramDraft } from '../../domain/Diagram';
import { DiagramNotFoundError } from '../../domain/errors';
import { Slug } from '../../domain/Slug';
import type { BlobStore, Clock, DiagramCache, DiagramRepository } from '../ports';
import { prepareSnapshots, writeSnapshots } from './snapshots';

export class UpdateDiagram {
  constructor(
    private readonly repo: DiagramRepository,
    private readonly cache: DiagramCache,
    private readonly blobs: BlobStore,
    private readonly clock: Clock
  ) {}

  async execute(slug: string, draft: DiagramDraft): Promise<Diagram> {
    Slug.assertValid(slug);
    const existing = await this.repo.findBySlug(slug);
    if (!existing) {
      throw new DiagramNotFoundError();
    }

    const prepared = prepareSnapshots(draft);
    const keys = await writeSnapshots(this.blobs, slug, prepared);

    const { diagramType: _previousType, ...rest } = existing;
    const updated: Diagram = {
      ...rest,
      title: draft.title,
      code: draft.code,
      config: draft.config,
      rough: draft.rough,
      ...(draft.diagramType ? { diagramType: draft.diagramType } : {}),
      svgKey: keys.svgKey ?? existing.svgKey,
      pngKey: keys.pngKey ?? existing.pngKey,
      ogKey: keys.ogKey ?? existing.ogKey,
      version: existing.version + 1,
      updatedAt: this.clock.now()
    };
    if (!updated.svgKey) delete updated.svgKey;
    if (!updated.pngKey) delete updated.pngKey;
    if (!updated.ogKey) delete updated.ogKey;

    await this.repo.update(updated);
    await this.cache.invalidate(slug);
    await this.cache.set(updated);
    return updated;
  }
}

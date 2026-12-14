// src/use-cases/diagrams/SaveDiagram.ts
import { normalizeProjectKey, normalizeTags, type Diagram, type DiagramDraft } from '../../domain/Diagram';
import { Slug } from '../../domain/Slug';
import type { BlobStore, Clock, DiagramCache, DiagramRepository, IdGenerator } from '../ports';
import { prepareSnapshots, writeSnapshots } from './snapshots';

export class SaveDiagram {
  constructor(
    private readonly repo: DiagramRepository,
    private readonly cache: DiagramCache,
    private readonly blobs: BlobStore,
    private readonly clock: Clock,
    private readonly ids: IdGenerator
  ) {}

  async execute(draft: DiagramDraft): Promise<Diagram> {
    const prepared = prepareSnapshots(draft);
    const slug = Slug.fromTitle(draft.title, this.ids.slugSuffix());
    const keys = await writeSnapshots(this.blobs, slug, prepared);
    const now = this.clock.now();

    const diagram: Diagram = {
      id: this.ids.uuid(),
      slug,
      title: draft.title,
      code: draft.code,
      config: draft.config,
      rough: draft.rough,
      ...(draft.diagramType ? { diagramType: draft.diagramType } : {}),
      projectKey: normalizeProjectKey(draft.projectKey),
      tags: normalizeTags(draft.tags),
      ...keys,
      version: 1,
      createdAt: now,
      updatedAt: now
    };

    await this.repo.insert(diagram);
    await this.cache.set(diagram);
    return diagram;
  }
}

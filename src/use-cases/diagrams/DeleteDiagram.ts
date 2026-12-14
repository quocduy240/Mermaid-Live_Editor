// src/use-cases/diagrams/DeleteDiagram.ts
import { BlobKeys } from '../../domain/Diagram';
import { Slug } from '../../domain/Slug';
import type { BlobStore, DiagramCache, DiagramRepository } from '../ports';

export class DeleteDiagram {
  constructor(
    private readonly repo: DiagramRepository,
    private readonly cache: DiagramCache,
    private readonly blobs: BlobStore
  ) {}

  async execute(slug: string): Promise<void> {
    Slug.assertValid(slug);
    const existing = await this.repo.findBySlug(slug);

    await this.repo.delete(slug);
    await this.cache.invalidate(slug);
    await this.blobs.delete(existing?.svgKey ?? BlobKeys.svg(slug));
    await this.blobs.delete(existing?.pngKey ?? BlobKeys.png(slug));
    await this.blobs.delete(existing?.ogKey ?? BlobKeys.og(slug));
  }
}

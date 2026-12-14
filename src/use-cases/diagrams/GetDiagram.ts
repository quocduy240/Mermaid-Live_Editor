// src/use-cases/diagrams/GetDiagram.ts
import type { Diagram } from '../../domain/Diagram';
import { DiagramNotFoundError } from '../../domain/errors';
import { Slug } from '../../domain/Slug';
import type { DiagramCache, DiagramRepository } from '../ports';

export class GetDiagram {
  constructor(
    private readonly repo: DiagramRepository,
    private readonly cache: DiagramCache
  ) {}

  async execute(slug: string): Promise<Diagram> {
    Slug.assertValid(slug);

    const cached = await this.cache.get(slug);
    if (cached) {
      return cached;
    }

    const found = await this.repo.findBySlug(slug);
    if (!found) {
      throw new DiagramNotFoundError();
    }
    await this.cache.set(found);
    return found;
  }
}

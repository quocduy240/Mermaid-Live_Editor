// src/use-cases/diagrams/RestoreDiagram.ts
import type { Diagram } from '../../domain/Diagram';
import { DiagramNotFoundError } from '../../domain/errors';
import { Slug } from '../../domain/Slug';
import type { Clock, DiagramCache, DiagramRepository } from '../ports';

export class RestoreDiagram {
  constructor(
    private readonly repo: DiagramRepository,
    private readonly cache: DiagramCache,
    private readonly clock: Clock = { now: () => Date.now() }
  ) {}

  async execute(slug: string): Promise<Diagram> {
    Slug.assertValid(slug);
    const restored = await this.repo.restore(slug, this.clock.now());
    if (!restored) {
      throw new DiagramNotFoundError();
    }
    await this.cache.invalidate(slug);
    await this.cache.set(restored);
    return restored;
  }
}

// src/use-cases/diagrams/ResolveShortLink.ts
import type { Diagram } from '../../domain/Diagram';
import { DiagramNotFoundError, InvalidSlugError } from '../../domain/errors';
import type { GetDiagram } from './GetDiagram';

/** Short links never fail loudly: unknown or malformed slugs resolve to `null`. */
export class ResolveShortLink {
  constructor(private readonly getDiagram: GetDiagram) {}

  async execute(slug: string): Promise<Diagram | null> {
    try {
      return await this.getDiagram.execute(slug);
    } catch (error) {
      if (error instanceof DiagramNotFoundError || error instanceof InvalidSlugError) {
        return null;
      }
      throw error;
    }
  }
}

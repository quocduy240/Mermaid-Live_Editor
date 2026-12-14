// src/use-cases/diagrams/ListDiagrams.ts
import type { Diagram } from '../../domain/Diagram';
import type { DiagramRepository } from '../ports';

export const DEFAULT_LIST_LIMIT = 50;

export class ListDiagrams {
  constructor(private readonly repo: DiagramRepository) {}

  async execute(limit = DEFAULT_LIST_LIMIT): Promise<Diagram[]> {
    const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 200);
    return this.repo.list(safeLimit);
  }
}

// src/use-cases/diagrams/ListDiagrams.ts
import { PROJECT_KEY_PATTERN, type Diagram } from '../../domain/Diagram';
import { ValidationError } from '../../domain/errors';
import type { DiagramRepository } from '../ports';

export const DEFAULT_LIST_LIMIT = 50;

export interface ListDiagramsOptions {
  limit?: number;
  projectKey?: string;
}

export class ListDiagrams {
  constructor(private readonly repo: DiagramRepository) {}

  async execute(arg?: number | string | ListDiagramsOptions): Promise<Diagram[]> {
    let rawLimit = DEFAULT_LIST_LIMIT;
    let rawProjectKey: string | undefined;

    if (typeof arg === 'number') {
      rawLimit = arg;
    } else if (typeof arg === 'string') {
      rawProjectKey = arg;
    } else if (arg && typeof arg === 'object') {
      if (typeof arg.limit === 'number') rawLimit = arg.limit;
      rawProjectKey = arg.projectKey;
    }

    const safeLimit = Math.min(Math.max(1, Math.floor(rawLimit)), 200);
    const trimmedKey = rawProjectKey?.trim();
    if (!trimmedKey || trimmedKey === 'all') {
      return this.repo.list(safeLimit);
    }
    if (!PROJECT_KEY_PATTERN.test(trimmedKey)) {
      throw new ValidationError('Invalid project key');
    }
    return this.repo.list(safeLimit, trimmedKey);
  }
}

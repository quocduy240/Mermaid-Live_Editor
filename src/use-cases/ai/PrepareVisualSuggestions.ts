// src/use-cases/ai/PrepareVisualSuggestions.ts
import type { DiagramLanguage } from '../../domain/DiagramRequest';
import { DomainError } from '../../domain/errors';
import type { VisualSuggestion } from '../../domain/VisualSuggestion';
import type { DiagramValidator, VisualSuggestionSource } from '../ports';
import type { GenerateDiagram } from './GenerateDiagram';

export interface PreparedVisual extends VisualSuggestion {
  diagramType: string;
  repaired: boolean;
}

/**
 * "Napkin mode" (browser): fetch suggestions, keep the ones that really render.
 * Broken Mermaid suggestions get one repair loop; broken infographics are dropped.
 */
export class PrepareVisualSuggestions {
  constructor(
    private readonly source: VisualSuggestionSource,
    private readonly validator: DiagramValidator,
    private readonly mermaidRepair: GenerateDiagram
  ) {}

  async execute(input: { sourceText: string; language: DiagramLanguage }): Promise<PreparedVisual[]> {
    const suggestions = await this.source.suggest(input);
    const prepared: PreparedVisual[] = [];

    for (const suggestion of suggestions) {
      const result = await this.validator.validate(suggestion.code);
      if (result.ok) {
        prepared.push({ ...suggestion, diagramType: result.diagramType, repaired: false });
        continue;
      }
      if (suggestion.engine !== 'mermaid') {
        continue;
      }
      try {
        const fixed = await this.mermaidRepair.repair(suggestion.code, result.error);
        prepared.push({ ...suggestion, code: fixed.code, diagramType: fixed.diagramType, repaired: true });
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
      }
    }
    return prepared;
  }
}

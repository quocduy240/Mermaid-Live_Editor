// src/use-cases/ai/SuggestVisuals.ts
import { createDiagramRequest } from '../../domain/DiagramRequest';
import { AiUnavailableError, DomainError } from '../../domain/errors';
import { parseVisualSuggestions, type VisualSuggestion } from '../../domain/VisualSuggestion';
import type { EnforceRateLimit } from '../access/AccessControl';
import type { Logger, VisualSuggester } from '../ports';
import type { AiLimits } from './RequestDiagramFromAi';

/** "Napkin mode" (server): one AI call returns up to 3 different visuals for a paragraph. */
export class SuggestVisuals {
  constructor(
    private readonly suggester: VisualSuggester,
    private readonly rateLimit: EnforceRateLimit,
    private readonly limits: AiLimits,
    private readonly logger: Logger
  ) {}

  async execute(input: { sourceText: string; language?: string }, clientId: string): Promise<VisualSuggestion[]> {
    const { sourceText, language } = createDiagramRequest({ sourceText: input.sourceText, language: input.language });

    await this.rateLimit.execute([
      { bucket: `ai:client:${clientId}`, limit: this.limits.perClientPerHour, windowSeconds: 3600 },
      { bucket: 'ai:global', limit: this.limits.globalPerDay, windowSeconds: 86_400 }
    ]);

    let raw: string;
    try {
      raw = await this.suggester.suggest({ sourceText, language });
    } catch (error) {
      if (error instanceof DomainError) throw error;
      this.logger.error('AI provider call failed (visual suggestions)', error);
      throw new AiUnavailableError();
    }
    return parseVisualSuggestions(raw);
  }
}

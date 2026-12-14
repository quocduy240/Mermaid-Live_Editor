// src/use-cases/ai/RequestDiagramFromAi.ts
import { createDiagramRequest } from '../../domain/DiagramRequest';
import { AiUnavailableError, DomainError, InvalidDiagramRequestError } from '../../domain/errors';
import { MermaidCode } from '../../domain/MermaidCode';
import type { EnforceRateLimit } from '../access/AccessControl';
import type { DiagramAi, Logger } from '../ports';

export type AiDiagramInput =
  | {
      mode: 'generate';
      request: { sourceText: string; kind?: string; direction?: string; language?: string; detail?: string };
    }
  | { mode: 'repair'; code: string; error: string };

export interface AiLimits {
  perClientPerHour: number;
  globalPerDay: number;
}

export const MAX_REPAIR_ERROR_LENGTH = 1_000;

/** Server side: one AI call per HTTP request, rate limited, output sanitised. */
export class RequestDiagramFromAi {
  constructor(
    private readonly ai: DiagramAi,
    private readonly rateLimit: EnforceRateLimit,
    private readonly limits: AiLimits,
    private readonly logger: Logger
  ) {}

  async execute(input: AiDiagramInput, clientId: string): Promise<{ code: string }> {
    // Validate before consuming quota so malformed calls are not counted.
    const request = input.mode === 'generate' ? createDiagramRequest(input.request) : null;
    if (input.mode === 'repair') {
      MermaidCode.from(input.code);
      if (!input.error.trim()) {
        throw new InvalidDiagramRequestError('Repair requires the parser error message');
      }
    }

    await this.rateLimit.execute([
      { bucket: `ai:client:${clientId}`, limit: this.limits.perClientPerHour, windowSeconds: 3600 },
      { bucket: 'ai:global', limit: this.limits.globalPerDay, windowSeconds: 86_400 }
    ]);

    let raw: string;
    try {
      if (input.mode === 'generate' && request) {
        raw = await this.ai.generate(request);
      } else if (input.mode === 'repair') {
        raw = await this.ai.repair(null, input.code, input.error.slice(0, MAX_REPAIR_ERROR_LENGTH));
      } else {
        throw new InvalidDiagramRequestError('Unsupported AI mode');
      }
    } catch (error) {
      if (error instanceof DomainError) throw error;
      this.logger.error('AI provider call failed', error);
      throw new AiUnavailableError();
    }

    return { code: MermaidCode.from(raw).value };
  }
}

// src/use-cases/ai/GenerateDiagram.ts
import type { DiagramRequest } from '../../domain/DiagramRequest';
import { DiagramGenerationFailedError, DomainError } from '../../domain/errors';
import { MermaidCode } from '../../domain/MermaidCode';
import type { DiagramAi, DiagramValidator, ProgressReporter } from '../ports';

export interface GeneratedDiagram {
  code: string;
  diagramType: string;
  attempts: number;
}

const silentProgress: ProgressReporter = { report: () => undefined };

/**
 * Generate → validate → repair loop. Runs in the browser where Mermaid's
 * parser is available; the AI port is a thin HTTP client to the server.
 */
export class GenerateDiagram {
  constructor(
    private readonly ai: DiagramAi,
    private readonly validator: DiagramValidator,
    private readonly maxAttempts = 3
  ) {}

  async execute(request: DiagramRequest, progress: ProgressReporter = silentProgress): Promise<GeneratedDiagram> {
    progress.report({ attempt: 1, max: this.maxAttempts, phase: 'generating' });
    const raw = await this.ai.generate(request);
    return this.loop(request, raw, progress);
  }

  /** Repairs existing code (e.g. the editor content) with the same loop. */
  async repair(code: string, error: string, progress: ProgressReporter = silentProgress): Promise<GeneratedDiagram> {
    progress.report({ attempt: 1, max: this.maxAttempts, phase: 'repairing' });
    const raw = await this.ai.repair(null, code, error);
    return this.loop(null, raw, progress);
  }

  private async loop(
    request: DiagramRequest | null,
    firstRaw: string,
    progress: ProgressReporter
  ): Promise<GeneratedDiagram> {
    let raw = firstRaw;
    let lastCode = firstRaw;
    let lastError = 'Unknown error';

    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      progress.report({ attempt, max: this.maxAttempts, phase: 'validating' });

      let code: string | null = null;
      try {
        code = MermaidCode.from(raw).value;
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        lastError = error.message;
      }

      if (code !== null) {
        lastCode = code;
        const result = await this.validator.validate(code);
        if (result.ok) {
          progress.report({ attempt, max: this.maxAttempts, phase: 'done' });
          return { code, diagramType: result.diagramType, attempts: attempt };
        }
        lastError = result.error;
      }

      if (attempt === this.maxAttempts) {
        break;
      }
      progress.report({ attempt: attempt + 1, max: this.maxAttempts, phase: 'repairing' });
      raw = await this.ai.repair(request, lastCode, lastError);
    }

    throw new DiagramGenerationFailedError(lastCode, lastError, this.maxAttempts);
  }
}
